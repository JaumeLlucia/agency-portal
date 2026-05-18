// src/app/api/content/generate-video/status/route.ts
//
// Multi-provider status polling for video generation jobs.
// Reads manifest.provider to route to the correct backend.
//
// Two modes:
//   1. Multi-shot: receives clip_queue[] — checks every job in parallel
//   2. Single video: reads request_id + provider from assembly_manifest
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { getVideoJobStatus } from '@/lib/video-providers'
import type { VideoProviderID } from '@/lib/model-router'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type ClipJob = {
  request_id:       string
  provider:         VideoProviderID
  order:            number
  model:            string
  duration_seconds: number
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

  // ── Mode 1: Multi-shot clip queue polling ─────────────────────────────────
  if (clip_queue && clip_queue.length > 0) {
    const results = await Promise.allSettled(
      clip_queue.map(async (job): Promise<
        | { kind: 'pending';   job: ClipJob }
        | { kind: 'completed'; clip: { order: number; url: string; duration_seconds: number } }
        | { kind: 'failed';    job: ClipJob; reason: string }
      > => {
        // Default provider to 'fal' for backward-compat with old manifests
        const provider: VideoProviderID = (job.provider as VideoProviderID) || 'fal'

        let jobStatus: Awaited<ReturnType<typeof getVideoJobStatus>>
        try {
          jobStatus = await getVideoJobStatus(provider, job.request_id, job.model)
        } catch {
          return { kind: 'pending', job }
        }

        if (jobStatus.status === 'processing') return { kind: 'pending', job }
        if (jobStatus.status === 'failed')     return { kind: 'failed', job, reason: jobStatus.error }

        // completed
        return {
          kind: 'completed',
          clip: { order: job.order, url: jobStatus.videoUrl, duration_seconds: job.duration_seconds },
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
    if (pending.length === 0 && completed.length === total)  status = 'complete'
    else if (pending.length === 0)                           status = 'complete_with_errors'
    else                                                     status = 'pending'

    return NextResponse.json({
      status,
      clips:         completed,
      pending_queue: pending,
      failed_clips:  failed.length > 0 ? failed : undefined,
      progress_pct:  progress,
    })
  }

  // ── Mode 2: Single video polling ──────────────────────────────────────────
  const supabase = await getSupabase()

  const { data: item } = await supabase
    .from('content_items')
    .select('assembly_manifest, video_url')
    .eq('id', item_id)
    .single()

  if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  if (item.video_url) return NextResponse.json({ status: 'complete', video_url: item.video_url })

  const manifest = item.assembly_manifest as Record<string, any> | null
  if (!manifest?.request_id) {
    return NextResponse.json(
      { error: 'No video job found. Submit a video generation request first.' },
      { status: 400 }
    )
  }

  const { request_id, model, provider: manifestProvider } = manifest
  const provider: VideoProviderID = (manifestProvider as VideoProviderID) || 'fal'

  let jobStatus: Awaited<ReturnType<typeof getVideoJobStatus>>
  try {
    jobStatus = await getVideoJobStatus(provider, request_id, model)
  } catch (err: any) {
    return NextResponse.json({ status: 'pending', message: `Status check failed: ${err.message}` })
  }

  if (jobStatus.status === 'processing') {
    return NextResponse.json({ status: 'pending', progress: jobStatus.progress })
  }

  if (jobStatus.status === 'failed') {
    await supabase
      .from('content_items')
      .update({ assembly_manifest: { ...manifest, error: jobStatus.error, failed_at: new Date().toISOString() } })
      .eq('id', item_id)
    return NextResponse.json({ status: 'failed', error: jobStatus.error })
  }

  // COMPLETED — download and persist to Supabase Storage (fal.ai URLs expire)
  let persistedUrl = jobStatus.videoUrl
  try {
    const videoRes = await fetch(jobStatus.videoUrl)
    const buffer   = Buffer.from(await videoRes.arrayBuffer())
    const filename = `${client_id}/${item_id}-${Date.now()}.mp4`

    const { error: uploadErr } = await supabase.storage
      .from('content-videos')
      .upload(filename, buffer, { contentType: 'video/mp4', upsert: true })

    if (!uploadErr) {
      const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)
      persistedUrl = pub.publicUrl
    }
  } catch { /* keep provider URL as fallback */ }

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
