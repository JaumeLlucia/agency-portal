// src/app/api/content/generate-video/status/route.ts
//
// Called by the client every 5 seconds to check clip generation progress.
// For each completed clip: downloads from fal.ai, uploads to Supabase Storage,
// returns the permanent URL.
// When all clips are ready, returns status: 'complete' with all clip URLs.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import * as fal from '@fal-ai/serverless-client'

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

// POST body: { client_id, item_id, clip_queue: [{ order, request_id, model, duration }] }
export async function POST(req: NextRequest) {
  const body       = await req.json()
  const client_id  = String(body.client_id || '').trim().slice(0, 36)
  const item_id    = String(body.item_id   || '').trim().slice(0, 36)
  const clip_queue = Array.isArray(body.clip_queue) ? body.clip_queue : []

  if (!client_id || !item_id || clip_queue.length === 0) {
    return NextResponse.json({ error: 'client_id, item_id, and clip_queue are required' }, { status: 400 })
  }

  const supabase     = await getSupabase()
  const completedClips: any[] = []
  const pendingClips:   any[] = []
  const failedClips:    any[] = []

  // Check each clip in parallel
  await Promise.allSettled(
    clip_queue.map(async (clip: any) => {
      try {
        const status = await fal.queue.status(clip.model, {
          requestId: clip.request_id,
          logs:      false,
        }) as any

        if (status.status === 'COMPLETED') {
          // Fetch the result
          const result = await fal.queue.result(clip.model, {
            requestId: clip.request_id,
          }) as any

          const videoUrl = result?.video?.url
          if (!videoUrl) {
            failedClips.push({ order: clip.order, error: 'No video URL in result' })
            return
          }

          // Download and store in Supabase Storage (fal.ai URLs expire)
          const videoRes = await fetch(videoUrl)
          const buffer   = Buffer.from(await videoRes.arrayBuffer())
          const filename = `${client_id}/${item_id}-shot-${clip.order}-${Date.now()}.mp4`

          const { error: uploadErr } = await supabase.storage
            .from('content-videos')
            .upload(filename, buffer, { contentType: 'video/mp4', upsert: true })

          const { data: pub } = supabase.storage
            .from('content-videos')
            .getPublicUrl(filename)

          completedClips.push({
            order:    clip.order,
            url:      uploadErr ? videoUrl : pub.publicUrl, // fallback to fal.ai URL if storage fails
            duration: clip.duration,
          })

        } else if (status.status === 'FAILED' || status.status === 'CANCELLED') {
          failedClips.push({ order: clip.order, error: status.error || 'Generation failed' })

        } else {
          // IN_QUEUE or IN_PROGRESS
          pendingClips.push({ order: clip.order, request_id: clip.request_id, model: clip.model, duration: clip.duration })
        }
      } catch (err: any) {
        // Status check failed — treat as still pending, not failed
        pendingClips.push({ order: clip.order, request_id: clip.request_id, model: clip.model, duration: clip.duration })
      }
    })
  )

  const allDone = pendingClips.length === 0

  // Sort completed clips by order
  completedClips.sort((a, b) => a.order - b.order)

  return NextResponse.json({
    status:          allDone && failedClips.length === 0 ? 'complete' : allDone ? 'complete_with_errors' : 'pending',
    completed:       completedClips.length,
    pending:         pendingClips.length,
    failed:          failedClips.length,
    total:           clip_queue.length,
    clips:           completedClips,           // ready clips with permanent URLs
    pending_queue:   pendingClips,             // pass back to next poll call
    failed_clips:    failedClips,
    progress_pct:    Math.round((completedClips.length / clip_queue.length) * 100),
  })
}