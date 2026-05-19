// src/app/api/content/generate-video/route.ts
//
// Video generation via fal.ai async queue (Kling models).
//
// Two modes:
//   1. Multi-shot text-to-video: receives a shots[] from new-video page. Submits
//      every shot in parallel with fal.queue.submit() and returns a clip_queue
//      for the client (or n8n) to poll.
//   2. Image-to-video: animates a single content item's brand image (used from
//      the content review page). Returns a single request_id for polling.
//
// Both modes use fal.queue.submit() because Kling takes 2–5 min per clip,
// which is well beyond any Vercel function timeout.
//
// Polling: client or n8n calls /api/content/generate-video/status until done.
//
// Model choices (verified against fal.ai April 2026):
//   - text-to-video standard → v2.5-turbo pro (fastest, cheapest working t2v)
//   - text-to-video pro      → v2.1 master    (best cinematic quality)
//   - image-to-video         → v3             (Kling 3.0 is i2v-only)
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildBrandedVideoPrompt, getBrandImageUrls } from '@/lib/brand-prompt'
import {
  routeVideoModel,
  videoModelChain,
  FAL_VIDEO_MODELS,
  estimateVideoCost,
  estimateChainVideoCost,
  type RouteTier,
  type VideoPurpose,
} from '@/lib/model-router'

// Give this route enough room on Vercel for parallel queue submissions.
// fal.queue.submit() is fast (~1-3s each) but the total budget needs to
// comfortably cover 5-10 shots even if fal is slow to respond.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

fal.config({ credentials: process.env.FAL_API_KEY! })

// Kling 3.0 is image-to-video only on fal.ai — there is no v3 text-to-video
// endpoint. Text-to-video uses the older but stable Kling lines.
const KLING_IMAGE_TO_VIDEO = {
  standard: 'fal-ai/kling-video/v3/standard/image-to-video',
  pro:      'fal-ai/kling-video/v3/pro/image-to-video',
}

const KLING_TEXT_TO_VIDEO = {
  standard: 'fal-ai/kling-video/v2.5-turbo/pro/text-to-video',
  pro:      'fal-ai/kling-video/v2.1/master/text-to-video',
}

// Estimated cost per 5s clip in EUR (fal.ai USD prices, close enough to EUR)
// v2.5-turbo: $0.35 / 5s   ·   v2.1 master: $1.40 / 5s
const CLIP_COST = { standard: 0.35, pro: 1.40 }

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

  const quality = (body.quality === 'pro' ? 'pro' : 'standard') as 'standard' | 'pro'
  const shots   = Array.isArray(body.shots)
    ? body.shots as Array<{ order: number; visual_prompt: string; duration_seconds: number }>
    : null

  // video_purpose — new routing field (replaces video_style for 2026 models)
  //   'broll'          → cinematic B-roll (Veo 3.1 prod / Hailuo 02 test)
  //   'spokesperson'   → talking avatar with lip-sync (Hedra Character-3)
  //   'product_motion' → animate a product still (Kling i2v / LTX 2.0 Pro)
  //   'artistic'       → stylized brand film (Seedance 2.0)
  //
  // video_style is kept as a deprecated alias for one sprint.
  const rawPurpose = body.video_purpose || body.video_style || 'broll'
  const video_purpose = (['broll', 'spokesperson', 'product_motion', 'artistic'].includes(rawPurpose)
    ? rawPurpose
    : rawPurpose === 'spokesperson' ? 'spokesperson'
    : rawPurpose === 'artistic'     ? 'artistic'
    : rawPurpose === 'product'      ? 'product_motion'
    : 'broll') as VideoPurpose

  // tier — 'production' uses premium models; 'test' uses cheap models during pipeline iteration
  const tier = (['production', 'test'].includes(body.tier) ? body.tier : 'production') as RouteTier

  // Legacy kling flag: if video_style === 'kling' explicitly, stay on the Kling path
  const forceKling = (body.video_style === 'kling' && !body.video_purpose)
  const needs_spokesperson = video_purpose === 'spokesperson'

  const supabase = await getSupabase()

  // Fetch brand profile for visual consistency across all shots/videos
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  const brandImageUrls = brand ? getBrandImageUrls(brand) : []
  const hasBrandImages = brandImageUrls.length > 0

  // ── Mode 0: Multi-tier chain — handles both multi-shot (shots[]) and single clip ──
  // Replaces the old binary kling/professional split.
  // When shots[] is present (from the review page), submits each shot in parallel
  // using the chain model — same pattern as the old Kling multi-shot mode.
  // When no shots, does a single clip from body.prompt / body.direction.
  if (!forceKling) {
    const chain = videoModelChain({
      tier,
      video_purpose,
      has_brand_images: hasBrandImages,
      has_image_source: video_purpose === 'product_motion' && !!body.image_url,
    })

    const model = chain[0]
    const aspectRatio = String(body.platform || 'instagram').includes('linkedin') ? '16:9' : '9:16'

    // ── Multi-shot path: shots[] from the review page ─────────────────────
    if (shots && shots.length > 0) {
      const submissions = await Promise.allSettled(
        shots.map(shot => {
          const enrichedPrompt = brand
            ? buildBrandedVideoPrompt(shot.visual_prompt, brand)
            : shot.visual_prompt

          return fal.queue.submit(model as any, {
            input: {
              prompt:          enrichedPrompt,
              duration:        String(Math.min(Math.max(shot.duration_seconds || 5, 3), 10)),
              aspect_ratio:    aspectRatio,
              negative_prompt: 'blur, distort, low quality, watermark, text overlay, generic stock footage',
            },
          }) as Promise<{ request_id: string }>
        })
      )

      const clip_queue: Array<{ request_id: string; order: number; model: string; duration_seconds: number; tier: string }> = []
      const errors: string[] = []

      submissions.forEach((res, idx) => {
        const shot = shots[idx]
        if (res.status === 'fulfilled' && res.value?.request_id) {
          clip_queue.push({
            request_id:       res.value.request_id,
            order:            shot.order,
            model,
            duration_seconds: shot.duration_seconds,
            tier,
          })
        } else {
          const msg = res.status === 'rejected'
            ? (res.reason?.message || String(res.reason))
            : 'no request_id returned'
          errors.push(`Shot ${shot.order}: ${msg}`)
        }
      })

      if (clip_queue.length === 0) {
        return NextResponse.json(
          { error: `All clip submissions failed. ${errors.join(' · ')}` },
          { status: 500 }
        )
      }

      await supabase
        .from('content_items')
        .update({
          generation_tier: tier,
          assembly_manifest: {
            clip_queue,
            model,
            tier,
            video_purpose,
            submitted_at: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', item_id)

      try {
        await supabase.from('generation_jobs').insert({
          client_id, item_id,
          job_type:     'video_clips',
          model,
          provider:     'fal',
          tier,
          cost_eur:     clip_queue.length * estimateVideoCost(model, 5),
          status:       'processing',
          triggered_by: body.triggered_by || 'operator',
        })
      } catch { /* non-critical */ }

      return NextResponse.json({
        success:    true,
        clip_queue,
        model,
        tier,
        video_purpose,
        errors:     errors.length > 0 ? errors : undefined,
        message:    `${clip_queue.length}/${shots.length} clips queued with ${model} (${tier} tier). Poll /api/content/generate-video/status.`,
      })
    }

    // ── Single-clip path: no shots[], use body.prompt / body.direction ────
    const duration_seconds = parseInt(body.duration_seconds) || 5
    const basePrompt = String(body.prompt || body.direction || '').trim().slice(0, 1000)
    const enrichedPrompt = brand ? buildBrandedVideoPrompt(basePrompt, brand) : basePrompt

    let request_id: string
    try {
      const result = await fal.queue.submit(model as any, {
        input: {
          prompt:       enrichedPrompt,
          aspect_ratio: aspectRatio,
          duration:     String(duration_seconds),
        },
      }) as { request_id: string }
      request_id = result.request_id
    } catch (err: any) {
      return NextResponse.json({ error: `Video queue failed: ${err.message}` }, { status: 500 })
    }

    await supabase
      .from('content_items')
      .update({
        generation_tier: tier,
        assembly_manifest: {
          request_id, model, tier, video_purpose,
          submitted_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    try {
      await supabase.from('generation_jobs').insert({
        client_id, item_id,
        job_type:     'video_generation',
        model,
        provider:     'fal',
        tier,
        cost_eur:     estimateVideoCost(model, duration_seconds),
        status:       'processing',
        triggered_by: body.triggered_by || 'operator',
      })
    } catch { /* non-critical */ }

    return NextResponse.json({
      success: true,
      request_id,
      model,
      tier,
      video_purpose,
      message: `Video queued with ${model} (${tier} tier). Poll /api/content/generate-video/status.`,
    })
  }

  // ── Mode 1: Multi-shot text-to-video (Kling legacy) ──────────────────────
  // Reached when forceKling=true (explicit video_style='kling') or as a
  // backward-compat path. New callers should use video_purpose + tier instead.
  if (shots && shots.length > 0) {
    const model = KLING_TEXT_TO_VIDEO[quality]

    // Submit every shot in parallel. Sequential loops burn through the Vercel
    // budget and were the original cause of "stuck when generating clips".
    // Kling text-to-video expects duration as a string ("5", "10", ...) and
    // aspect_ratio as "16:9" / "9:16" / "1:1".
    // Enhance each shot's visual_prompt with brand context for visual consistency.
    const submissions = await Promise.allSettled(
      shots.map(shot => {
        // Apply brand visual identity to each shot so all clips look cohesive
        const enrichedPrompt = brand
          ? buildBrandedVideoPrompt(shot.visual_prompt, brand)
          : shot.visual_prompt

        return fal.queue.submit(model as any, {
          input: {
            prompt:         enrichedPrompt,
            duration:       String(Math.min(Math.max(shot.duration_seconds || 5, 3), 10)),
            aspect_ratio:   '9:16',
            negative_prompt: 'blur, distort, low quality, watermark, text overlay, generic stock footage',
            cfg_scale:      0.5,
          },
        }) as Promise<{ request_id: string }>
      })
    )

    const clip_queue: Array<{ request_id: string; order: number; model: string; duration_seconds: number }> = []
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
        errors.push(`Shot ${shot.order}: ${msg}`)
      }
    })

    if (clip_queue.length === 0) {
      return NextResponse.json(
        { error: `All clip submissions failed. ${errors.join(' · ')}` },
        { status: 500 }
      )
    }

    await supabase
      .from('content_items')
      .update({
        assembly_manifest: {
          clip_queue,
          quality,
          model,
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
      errors:     errors.length > 0 ? errors : undefined,
      message:    `${clip_queue.length}/${shots.length} clips queued. Poll /api/content/generate-video/status (~2-5 min per clip).`,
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

  // Build motion prompt with full brand context for visual consistency
  const baseMotionPrompt = motion_prompt || item.direction || 'Animate this scene with subtle natural movement.'
  const prompt = brand
    ? buildBrandedVideoPrompt(baseMotionPrompt, brand)
    : `${baseMotionPrompt} Slow cinematic camera movement, warm natural light, authentic atmosphere. No text overlays. Social media quality.`

  const aspectRatio = item.platform === 'linkedin' ? '16:9' : '9:16'
  const model       = KLING_IMAGE_TO_VIDEO[quality]

  let request_id: string
  try {
    // Kling v3 image-to-video — duration as a seconds string for consistency
    // with the text-to-video endpoints, which require string values.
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
