// src/app/api/content/generate-video/route.ts
//
// Video generation using Kling 3.0 via fal.ai async queue.
//
// Two modes:
//   1. Multi-shot text-to-video: receives a shots[] from new-video page, submits each
//      shot as a separate Kling job, returns clip_queue for polling.
//   2. Image-to-video: animates a single content item's brand image (used from the
//      content review page). Returns a single request_id for polling.
//
// Both modes use fal.queue.submit() — Vercel's 60s timeout cannot support
// synchronous Kling generation (~2-5 min per clip).
//
// Polling: client calls /api/content/generate-video/status until done.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'

fal.config({ credentials: process.env.FAL_API_KEY! })

const KLING_IMAGE_TO_VIDEO = {
  standard: 'fal-ai/kling-video/v3/standard/image-to-video',
  pro:      'fal-ai/kling-video/v3/pro/image-to-video',
}

const KLING_TEXT_TO_VIDEO = {
  standard: 'fal-ai/kling-video/v3/standard/text-to-video',
  pro:      'fal-ai/kling-video/v3/pro/text-to-video',
}

// Estimated cost per clip in EUR
const CLIP_COST = { standard: 0.10, pro: 0.25 }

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

// Build a motion prompt for image-to-video from brand context
function buildMotionPrompt(direction: string, visualStyle: string): string {
  const base = direction
    ? `Bring this scene to life: ${direction.slice(0, 200)}.`
    : 'Animate this scene with subtle natural movement.'
  const style = visualStyle ? ` Visual style: ${visualStyle}.` : ''
  return `${base}${style} Slow cinematic camera movement, warm natural light, authentic atmosphere. No text overlays. Social media quality.`
}

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id   || '').trim().slice(0, 36)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const quality = (body.quality === 'pro' ? 'pro' : 'standard') as 'standard' | 'pro'
  const shots   = Array.isArray(body.shots)
    ? body.shots as Array<{ order: number; visual_prompt: string; duration_seconds: number }>
    : null

  const supabase = await getSupabase()

  // ── Mode 1: Multi-shot text-to-video ─────────────────────────────────────
  if (shots && shots.length > 0) {
    const model     = KLING_TEXT_TO_VIDEO[quality]
    const clip_queue: Array<{ request_id: string; order: number; model: string; duration_seconds: number }> = []
    const errors:    string[] = []

    for (const shot of shots) {
      try {
        const result = await fal.queue.submit(model as any, {
          input: {
            prompt:       shot.visual_prompt,
            duration:     String(Math.min(shot.duration_seconds || 5, 10)),
            aspect_ratio: '9:16',
          },
        }) as { request_id: string }
        clip_queue.push({
          request_id:       result.request_id,
          order:            shot.order,
          model,
          duration_seconds: shot.duration_seconds,
        })
      } catch (err: any) {
        errors.push(`Shot ${shot.order}: ${err.message}`)
      }
    }

    if (clip_queue.length === 0) {
      return NextResponse.json(
        { error: `All clip submissions failed: ${errors.join('; ')}` },
        { status: 500 }
      )
    }

    await supabase
      .from('content_items')
      .update({
        assembly_manifest: {
          clip_queue,
          quality,
          submitted_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    try {
      await supabase.from('generation_jobs').insert({
        client_id,
        item_id,
        job_type:     'video_clips',
        model,
        cost_eur:     clip_queue.length * CLIP_COST[quality],
        status:       'processing',
        triggered_by: 'operator',
      })
    } catch { /* non-critical */ }

    return NextResponse.json({
      success:    true,
      clip_queue,
      model,
      message:    `${clip_queue.length}/${shots.length} clips queued with Kling 3.0. Poll /api/content/generate-video/status (~2-5 min per clip).`,
    })
  }

  // ── Mode 2: Single image-to-video ────────────────────────────────────────
  const motion_prompt = String(body.motion_prompt || '').trim().slice(0, 500)

  const { data: item } = await supabase
    .from('content_items')
    .select('image_url, direction, platform')
    .eq('id', item_id)
    .single()

  if (!item?.image_url) {
    return NextResponse.json(
      { error: 'Content item has no image. Generate an image first before creating video.' },
      { status: 400 }
    )
  }

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('visual_style')
    .eq('client_id', client_id)
    .single()

  const prompt      = motion_prompt || buildMotionPrompt(item.direction || '', brand?.visual_style || '')
  const aspectRatio = item.platform === 'linkedin' ? '16:9' : '9:16'
  const model       = KLING_IMAGE_TO_VIDEO[quality]

  let request_id: string
  try {
    const result = await fal.queue.submit(model as any, {
      input: {
        prompt,
        image_url:    item.image_url,
        duration:     '5',
        aspect_ratio: aspectRatio,
      },
    }) as { request_id: string }
    request_id = result.request_id
  } catch (err: any) {
    return NextResponse.json({ error: `Video queue submission failed: ${err.message}` }, { status: 500 })
  }

  await supabase
    .from('content_items')
    .update({
      assembly_manifest: {
        request_id,
        model,
        prompt,
        source_image_url: item.image_url,
        aspect_ratio:     aspectRatio,
        submitted_at:     new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      item_id,
      job_type:     'video_generation',
      model,
      cost_eur:     CLIP_COST[quality],
      status:       'processing',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    success:    true,
    request_id,
    model,
    message:    'Video queued with Kling 3.0. Poll /api/content/generate-video/status (~2-5 min).',
  })
}
