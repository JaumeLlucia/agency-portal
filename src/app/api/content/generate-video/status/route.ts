// src/app/api/content/generate-video/status/route.ts
//
// Polls Luma Dream Machine queue for a video generation job.
// Called by the client UI every 5 seconds after submitting a video job.
//
// Flow:
//   1. Fetch item's assembly_manifest to get request_id + model
//   2. Check fal.ai queue status
//   3. If COMPLETED: download video, upload to Supabase Storage, write video_url to item
//   4. Return status + video_url when ready
//
// Body: { item_id: string, client_id: string }
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'

fal.config({ credentials: process.env.FAL_API_KEY! })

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
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id   || '').trim().slice(0, 36)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Get the item's assembly_manifest for the request_id
  const { data: item } = await supabase
    .from('content_items')
    .select('assembly_manifest, video_url')
    .eq('id', item_id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  // If already completed from a previous poll, return immediately
  if (item.video_url) {
    return NextResponse.json({ status: 'complete', video_url: item.video_url })
  }

  const manifest = item.assembly_manifest as Record<string, any> | null
  if (!manifest?.request_id) {
    return NextResponse.json({ error: 'No video job found. Submit a video generation request first.' }, { status: 400 })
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
      .update({ assembly_manifest: { ...manifest, error: 'Generation failed', failed_at: new Date().toISOString() } })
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

  // Write video_url to content_item
  await supabase
    .from('content_items')
    .update({
      video_url:  persistedUrl,
      assembly_manifest: { ...manifest, completed_at: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Update generation job to completed
  try {
    await supabase
      .from('generation_jobs')
      .update({ status: 'completed' })
      .eq('item_id', item_id)
      .eq('job_type', 'video_generation')
      .eq('status', 'processing')
  } catch { /* non-critical */ }

  return NextResponse.json({
    status:    'complete',
    video_url: persistedUrl,
  })
}
