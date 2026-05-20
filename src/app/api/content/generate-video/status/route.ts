// src/app/api/content/generate-video/status/route.ts
//
// Polls fal.ai Kling queue for video generation job(s).
//
// Two modes:
//   1. Multi-shot: receives clip_queue[] in the request body. Checks every
//      job in parallel and returns completed clips + still-pending queue +
//      progress_pct.
//   2. Single video: no clip_queue — reads request_id from assembly_manifest,
//      downloads and persists the result when done.
//
// Body: { item_id, client_id, clip_queue? }
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildVideoInput } from '@/lib/video-input'

// Status checks hit fal.ai once per clip, plus a result() call for any that
// finished. Parallel execution keeps this well under the budget, but leave
// 60s in case fal is slow or Supabase storage upload takes a moment.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

fal.config({ credentials: process.env.FAL_API_KEY! })

type ClipJob = {
  request_id:       string
  order:            number
  model:            string
  duration_seconds: number
  // Stored at submission time for async fallback when Veo rejects during rendering
  prompt?:          string
  aspect_ratio?:    string
  fallback_chain?:  string[]
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const body       = await req.json()
  const client_id  = String(body.client_id || '').trim().slice(0, 36)
  const item_id    = String(body.item_id   || '').trim().slice(0, 36)
  const clip_queue = Array.isArray(body.clip_queue) ? (body.clip_queue as ClipJob[]) : null

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  // ── Mode 1: Multi-shot clip queue polling ─────────────────────────────
  if (clip_queue && clip_queue.length > 0) {
    // Check every job in parallel. Previously this was a sequential loop
    // which was another contributor to Vercel timeout pressure.
    const results = await Promise.allSettled(
      clip_queue.map(async (job): Promise<
        | { kind: 'pending';   job: ClipJob }
        | { kind: 'completed'; clip: { order: number; url: string; duration_seconds: number } }
        | { kind: 'failed';    job: ClipJob; reason: string }
      > => {
        let queueStatus: any
        try {
          queueStatus = await fal.queue.status(job.model, {
            requestId: job.request_id,
            logs:      false,
          }) as any
        } catch {
          // Transient failure — treat as pending and retry on next poll
          return { kind: 'pending', job }
        }

        if (queueStatus.status === 'IN_QUEUE' || queueStatus.status === 'IN_PROGRESS') {
          return { kind: 'pending', job }
        }

        if (queueStatus.status === 'FAILED' || queueStatus.status === 'CANCELLED') {
          const reason = queueStatus.error || queueStatus.detail || queueStatus.message || 'fal.ai reported failure'
          return { kind: 'failed', job, reason: `[${job.model}] ${reason}` }
        }

        // COMPLETED — fetch the video URL
        try {
          const result = await fal.queue.result(job.model, { requestId: job.request_id }) as any
          // Try all known output field paths across model families
          const url = result?.video?.url || result?.data?.video?.url || result?.output?.url || null
          if (!url) return { kind: 'failed', job, reason: `[${job.model}] generation completed but no video URL found in result` }
          return {
            kind: 'completed',
            clip: { order: job.order, url, duration_seconds: job.duration_seconds },
          }
        } catch (err: any) {
          const msg = String(err?.message || err)
          const status = err?.status ?? err?.statusCode ?? 0
          // Veo 3.1 reports async content-safety rejections as COMPLETED in the
          // queue, but fal.queue.result() returns 422 Unprocessable Entity.
          // When this happens and a fallback model is available, re-submit the
          // shot to the next model in chain and return it as pending.
          const isAsyncContentRejection =
            status === 422 ||
            msg.toLowerCase().includes('unprocessable entity') ||
            msg.includes('Could not generate')
          if (
            isAsyncContentRejection &&
            job.fallback_chain && job.fallback_chain.length > 0 &&
            job.prompt && job.aspect_ratio
          ) {
            const nextModel = job.fallback_chain[0]
            try {
              const resubmitInput = buildVideoInput(nextModel, job.prompt, job.aspect_ratio, job.duration_seconds)
              const resubmit = await fal.queue.submit(nextModel as any, { input: resubmitInput }) as { request_id: string }
              if (resubmit?.request_id) {
                console.warn(`Shot ${job.order}: ${job.model} async content rejection → resubmitted to ${nextModel}`)
                return {
                  kind: 'pending',
                  job: {
                    ...job,
                    request_id:    resubmit.request_id,
                    model:         nextModel,
                    fallback_chain: job.fallback_chain.slice(1),
                  },
                }
              }
            } catch { /* fallback submit also failed — surface original error */ }
          }
          return { kind: 'failed', job, reason: `[${job.model}] result fetch failed: ${err.message}` }
        }
      })
    )

    const completed: Array<{ order: number; url: string; duration_seconds: number }> = []
    const pending:   ClipJob[] = []
    const failed:    Array<{ order: number; reason: string }> = []

    for (const r of results) {
      if (r.status !== 'fulfilled') continue
      if (r.value.kind === 'completed') completed.push(r.value.clip)
      else if (r.value.kind === 'pending') pending.push(r.value.job)
      else failed.push({ order: r.value.job.order, reason: r.value.reason })
    }

    const total    = clip_queue.length
    const done     = total - pending.length
    const progress = Math.round((done / total) * 100)

    let status: 'pending' | 'complete' | 'complete_with_errors'
    if (pending.length === 0 && completed.length === total) {
      status = 'complete'
    } else if (pending.length === 0) {
      status = 'complete_with_errors'
    } else {
      status = 'pending'
    }

    return NextResponse.json({
      status,
      clips:         completed,
      pending_queue: pending,
      failed_clips:  failed.length > 0 ? failed : undefined,
      progress_pct:  progress,
    })
  }

  // ── Mode 2: Single video polling ──────────────────────────────────────
  const supabase = await getSupabase()

  const { data: item } = await supabase
    .from('content_items')
    .select('assembly_manifest, video_url')
    .eq('id', item_id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  // Already completed in a previous poll
  if (item.video_url) {
    return NextResponse.json({ status: 'complete', video_url: item.video_url })
  }

  const manifest = item.assembly_manifest as Record<string, any> | null
  if (!manifest?.request_id) {
    return NextResponse.json(
      { error: 'No video job found. Submit a video generation request first.' },
      { status: 400 }
    )
  }

  const { request_id, model } = manifest

  let queueStatus: any
  try {
    queueStatus = await fal.queue.status(model, {
      requestId: request_id,
      logs:      false,
    }) as any
  } catch (err: any) {
    return NextResponse.json({ status: 'pending', message: `Status check failed: ${err.message}` })
  }

  if (queueStatus.status === 'IN_QUEUE' || queueStatus.status === 'IN_PROGRESS') {
    return NextResponse.json({ status: 'pending', queue_status: queueStatus.status })
  }

  if (queueStatus.status === 'FAILED' || queueStatus.status === 'CANCELLED') {
    await supabase
      .from('content_items')
      .update({
        assembly_manifest: { ...manifest, error: 'Generation failed', failed_at: new Date().toISOString() },
      })
      .eq('id', item_id)
    return NextResponse.json({ status: 'failed', error: queueStatus.error || 'Video generation failed' })
  }

  // COMPLETED — fetch result
  let videoUrl: string | null = null
  try {
    const result = await fal.queue.result(model, { requestId: request_id }) as any
    videoUrl = result?.video?.url || null
  } catch (err: any) {
    return NextResponse.json({ status: 'failed', error: `Failed to retrieve result: ${err.message}` })
  }

  if (!videoUrl) {
    return NextResponse.json({ status: 'failed', error: 'No video URL in generation result' })
  }

  // Download and persist to Supabase Storage so the fal.ai URL doesn't expire
  let persistedUrl = videoUrl
  try {
    const videoRes = await fetch(videoUrl)
    const buffer   = Buffer.from(await videoRes.arrayBuffer())
    const filename = `${client_id}/${item_id}-${Date.now()}.mp4`

    const { error: uploadErr } = await supabase.storage
      .from('content-videos')
      .upload(filename, buffer, { contentType: 'video/mp4', upsert: true })

    if (!uploadErr) {
      const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)
      persistedUrl = pub.publicUrl
    }
  } catch { /* keep fal.ai URL as fallback */ }

  await supabase
    .from('content_items')
    .update({
      video_url:         persistedUrl,
      assembly_manifest: { ...manifest, completed_at: new Date().toISOString() },
      updated_at:        new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase
      .from('generation_jobs')
      .update({ status: 'completed' })
      .eq('item_id', item_id)
      .eq('job_type', 'video_generation')
      .eq('status', 'processing')
  } catch { /* non-critical */ }

  return NextResponse.json({ status: 'complete', video_url: persistedUrl })
}
