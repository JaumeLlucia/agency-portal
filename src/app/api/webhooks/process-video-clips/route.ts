/**
 * POST /api/webhooks/process-video-clips
 *
 * Called by n8n every few minutes. Advances the video clip pipeline for any
 * reel/video content items that are waiting on Kling. Runs in two stages so
 * operators never need to keep a browser tab open:
 *
 *   Stage A — SUBMIT
 *     Finds reel/video items with metadata.shots but no assembly_manifest.clip_queue
 *     and submits every shot to fal.queue (Kling text-to-video). Stores the
 *     returned request_ids as the clip_queue.
 *
 *   Stage B — POLL
 *     Finds items that already have a clip_queue in flight and checks the
 *     status of every pending job in parallel. Completed clips are added to
 *     assembly_manifest.clips. When all clips are ready, the manifest is
 *     marked clips_ready_at and the item is bumped to `clips_ready` so the
 *     operator (or a follow-up workflow) can trigger assembly.
 *
 * This is the missing automation bridge between "script written" and
 * "clips rendered" — it lets the clip pipeline run without the new-video
 * wizard being open in a browser.
 *
 * Body: {} — n8n just pings; the route discovers work itself.
 * Auth: x-webhook-secret header must match WEBHOOK_SECRET env var.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { timingSafeEqual } from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

fal.config({ credentials: process.env.FAL_API_KEY! })

// Must match generate-video/route.ts — keep these in sync.
const KLING_TEXT_TO_VIDEO = {
  standard: 'fal-ai/kling-video/v2.5-turbo/pro/text-to-video',
  pro:      'fal-ai/kling-video/v2.1/master/text-to-video',
}

const CLIP_COST = { standard: 0.35, pro: 1.40 }

type Shot = {
  order:            number
  visual_prompt:    string
  duration_seconds: number
  text_overlay?:    string | null
}

type ClipJob = {
  request_id:       string
  order:            number
  model:            string
  duration_seconds: number
}

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  try {
    return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
  } catch {
    return false
  }
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

// metadata is stored as JSONB but written as a string from generate-script —
// tolerate both shapes.
function parseJson(raw: any): Record<string, any> {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) } catch { return {} }
  }
  return raw
}

// ───────── Stage A: submit shots to Kling ─────────
async function submitShotsForItem(
  supabase: any,
  item: { id: string; client_id: string; metadata: any; assembly_manifest: any }
): Promise<{ ok: boolean; submitted: number; errors: string[] }> {
  const metadata = parseJson(item.metadata)
  const shots: Shot[] = Array.isArray(metadata.shots) ? metadata.shots : []
  if (shots.length === 0) return { ok: false, submitted: 0, errors: ['no shots in metadata'] }

  const manifest  = parseJson(item.assembly_manifest)
  const quality   = (manifest.quality === 'pro' ? 'pro' : 'standard') as 'standard' | 'pro'
  const model     = KLING_TEXT_TO_VIDEO[quality]

  const submissions = await Promise.allSettled(
    shots.map(shot =>
      fal.queue.submit(model as any, {
        input: {
          prompt:          shot.visual_prompt,
          duration:        String(Math.min(Math.max(shot.duration_seconds || 5, 3), 10)),
          aspect_ratio:    '9:16',
          negative_prompt: 'blur, distort, low quality, watermark, text overlay',
          cfg_scale:       0.5,
        },
      }) as Promise<{ request_id: string }>
    )
  )

  const clip_queue: ClipJob[] = []
  const errors: string[] = []

  submissions.forEach((res, idx) => {
    const shot = shots[idx]
    if (res.status === 'fulfilled' && res.value?.request_id) {
      clip_queue.push({
        request_id:       res.value.request_id,
        order:            shot.order,
        model,
        duration_seconds: shot.duration_seconds,
      })
    } else {
      const msg = res.status === 'rejected'
        ? (res.reason?.message || String(res.reason))
        : 'no request_id returned'
      errors.push(`shot ${shot.order}: ${msg}`)
    }
  })

  if (clip_queue.length === 0) {
    return { ok: false, submitted: 0, errors }
  }

  await supabase
    .from('content_items')
    .update({
      assembly_manifest: {
        ...manifest,
        clip_queue,
        quality,
        model,
        submitted_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id:    item.client_id,
      item_id:      item.id,
      job_type:     'video_clips',
      model,
      cost_eur:     clip_queue.length * CLIP_COST[quality],
      status:       'processing',
      triggered_by: 'n8n',
    })
  } catch { /* non-critical */ }

  return { ok: true, submitted: clip_queue.length, errors }
}

// ───────── Stage B: poll pending clip queues ─────────
async function pollClipsForItem(
  supabase: any,
  item: { id: string; client_id: string; assembly_manifest: any }
): Promise<{ ok: boolean; completed: number; pending: number; failed: number; all_done: boolean; item_id: string; client_id: string }> {
  const manifest = parseJson(item.assembly_manifest)
  const clipQueue: ClipJob[] = Array.isArray(manifest.clip_queue) ? manifest.clip_queue : []
  const alreadyCompleted: Array<{ order: number; url: string; duration_seconds: number }> =
    Array.isArray(manifest.clips) ? manifest.clips : []

  if (clipQueue.length === 0) {
    return { ok: false, completed: alreadyCompleted.length, pending: 0, failed: 0, all_done: alreadyCompleted.length > 0, item_id: item.id, client_id: item.client_id }
  }

  const results = await Promise.allSettled(
    clipQueue.map(async (job): Promise<
      | { kind: 'pending';   job: ClipJob }
      | { kind: 'completed'; clip: { order: number; url: string; duration_seconds: number } }
      | { kind: 'failed';    job: ClipJob; reason: string }
    > => {
      let status: any
      try {
        status = await fal.queue.status(job.model, { requestId: job.request_id, logs: false }) as any
      } catch {
        return { kind: 'pending', job }
      }

      if (status.status === 'IN_QUEUE' || status.status === 'IN_PROGRESS') {
        return { kind: 'pending', job }
      }

      if (status.status === 'FAILED' || status.status === 'CANCELLED') {
        return { kind: 'failed', job, reason: status.error || 'kling reported failure' }
      }

      try {
        const result = await fal.queue.result(job.model, { requestId: job.request_id }) as any
        const url = result?.video?.url
        if (!url) return { kind: 'failed', job, reason: 'no video url in result' }
        return { kind: 'completed', clip: { order: job.order, url, duration_seconds: job.duration_seconds } }
      } catch (err: any) {
        return { kind: 'failed', job, reason: err.message || 'result fetch failed' }
      }
    })
  )

  const newlyCompleted: Array<{ order: number; url: string; duration_seconds: number }> = []
  const stillPending:  ClipJob[] = []
  const failedClips:   Array<{ order: number; reason: string }> = []

  for (const r of results) {
    if (r.status !== 'fulfilled') continue
    if (r.value.kind === 'completed') newlyCompleted.push(r.value.clip)
    else if (r.value.kind === 'pending') stillPending.push(r.value.job)
    else failedClips.push({ order: r.value.job.order, reason: r.value.reason })
  }

  // Merge with anything we already finished in a previous poll
  const merged = [...alreadyCompleted, ...newlyCompleted]
    .filter((c, i, arr) => arr.findIndex(x => x.order === c.order) === i) // dedupe by order
    .sort((a, b) => a.order - b.order)

  const allDone = stillPending.length === 0

  const updatedManifest = {
    ...manifest,
    clip_queue:   stillPending,
    clips:        merged,
    failed_clips: failedClips.length > 0 ? failedClips : manifest.failed_clips,
    ...(allDone ? { clips_ready_at: new Date().toISOString() } : {}),
  }

  const updates: Record<string, any> = {
    assembly_manifest: updatedManifest,
    updated_at:        new Date().toISOString(),
  }
  // Flip status so the operator can spot ready-to-assemble items in the queue
  if (allDone && merged.length > 0) updates.status = 'clips_ready'

  await supabase.from('content_items').update(updates).eq('id', item.id)

  if (allDone) {
    try {
      await supabase
        .from('generation_jobs')
        .update({ status: 'completed' })
        .eq('item_id', item.id)
        .eq('job_type', 'video_clips')
        .eq('status', 'processing')
    } catch { /* non-critical */ }
  }

  return {
    ok:        true,
    completed: merged.length,
    pending:   stillPending.length,
    failed:    failedClips.length,
    all_done:  allDone,
    item_id:   item.id,
    client_id: item.client_id,
  }
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()

  // ── Stage A: items with a script but no clip_queue yet ─────────────
  // Limit to 2 per call so 2 × (parallel submits) stays safe in 60s.
  const { data: readyToSubmit } = await supabase
    .from('content_items')
    .select('id, client_id, metadata, assembly_manifest, content_type, status')
    .in('content_type', ['reel', 'video'])
    .in('status', ['in_review', 'pending_clips'])
    .not('metadata', 'is', null)
    .limit(2)

  const submissionReport: any[] = []
  for (const item of readyToSubmit || []) {
    const manifest = parseJson(item.assembly_manifest)
    const meta     = parseJson(item.metadata)
    // Skip if no shots to submit, or clip_queue already exists
    if (!Array.isArray(meta.shots) || meta.shots.length === 0) continue
    if (Array.isArray(manifest.clip_queue) && manifest.clip_queue.length > 0) continue
    if (Array.isArray(manifest.clips) && manifest.clips.length > 0) continue // already rendered

    const result = await submitShotsForItem(supabase, item)
    submissionReport.push({ item_id: item.id, ...result })
  }

  // ── Stage B: items with a clip_queue still in flight ─────────────
  // This is safe to run in bulk because polling is fast per-item.
  const { data: inFlight } = await supabase
    .from('content_items')
    .select('id, client_id, assembly_manifest')
    .in('content_type', ['reel', 'video'])
    .not('assembly_manifest', 'is', null)
    .limit(10)

  const pollReport: any[] = []
  for (const item of inFlight || []) {
    const manifest = parseJson(item.assembly_manifest)
    const queue    = Array.isArray(manifest.clip_queue) ? manifest.clip_queue : []
    if (queue.length === 0) continue // nothing in flight for this item

    const result = await pollClipsForItem(supabase, item)
    pollReport.push(result)
  }

  // Items that became fully rendered in this poll cycle — WF-08 uses this to
  // trigger assembly immediately rather than waiting for the next cron tick.
  const clipsReady = pollReport
    .filter((r: any) => r.all_done && r.completed > 0)
    .map((r: any) => ({ item_id: r.item_id, client_id: r.client_id }))

  return NextResponse.json({
    success:     true,
    submitted:   submissionReport.length,
    polled:      pollReport.length,
    submissions: submissionReport,
    polls:       pollReport,
    clips_ready: clipsReady,
  })
}
