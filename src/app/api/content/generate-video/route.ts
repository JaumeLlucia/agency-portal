// src/app/api/content/generate-video/route.ts
//
// Multi-provider video generation via fal.ai async queue.
//
// Two call paths:
//   1. Multi-shot (shots[] from the review page): submits every shot in parallel,
//      returns clip_queue for polling.
//   2. Single clip (no shots[], body.prompt): submits one clip, returns request_id.
//
// Model families and their verified API schemas (May 2026):
//   Veo 3.1   fal-ai/veo3.1  / fal-ai/veo3.1/fast
//     input:  { prompt, aspect_ratio, resolution, duration ('4s'|'6s'|'8s'), generate_audio }
//     output: result.video.url
//
//   Seedance 2.0   bytedance/seedance-2.0/text-to-video
//     input:  { prompt, aspect_ratio, resolution, duration (number), generate_audio }
//     output: result.video.url
//
//   Kling v2.1 Master / v3 Pro   fal-ai/kling-video/...
//     input:  { prompt, aspect_ratio, duration (string), negative_prompt }
//     output: result.video.url
//
//   LTX Video   fal-ai/ltx-video
//     input:  { prompt, aspect_ratio, duration (number) }
//     output: result.video.url
//
//   HappyHorse   alibaba/happy-horse/text-to-video
//     input:  { prompt, aspect_ratio, duration }
//     output: result.video.url
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildBrandedVideoPrompt, buildVideoShotHint, getBrandImageUrls, buildReelShotPrompt } from '@/lib/brand-prompt'
import {
  videoModelChain,
  FAL_VIDEO_MODELS,
  estimateVideoCost,
  type RouteTier,
  type VideoPurpose,
  type ReferenceMode,
} from '@/lib/model-router'
import { buildVideoInput, type VideoInputExtras } from '@/lib/video-input'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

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

// buildVideoInput and helpers (toVeoDuration, sanitizeForVeo, truncateForModel)
// live in @/lib/video-input — imported above.

// ── Rate-limit-aware fal queue submit ────────────────────────────────────────
// Retries up to 3 times with exponential backoff on 429 "Too many requests".
// All other errors are rethrown immediately.
async function submitWithRetry(
  model: string,
  input: Record<string, any>,
): Promise<{ request_id: string }> {
  const MAX = 3
  for (let attempt = 0; attempt < MAX; attempt++) {
    try {
      const result = await fal.queue.submit(model as any, { input }) as { request_id: string }
      return result
    } catch (err: any) {
      const msg   = String(err?.message || err).toLowerCase()
      const status = err?.status ?? err?.statusCode ?? 0
      const isRateLimit = status === 429 || msg.includes('too many requests') || msg.includes('rate limit')
      if (isRateLimit && attempt < MAX - 1) {
        const wait = 1500 * (attempt + 1)   // 1.5s, 3s
        console.warn(`[generate-video] 429 on ${model} (attempt ${attempt + 1}), retrying in ${wait}ms`)
        await new Promise(r => setTimeout(r, wait))
        continue
      }
      throw err
    }
  }
  throw new Error('submitWithRetry: exhausted (should not reach here)')
}

// ── Per-shot chain fallback ───────────────────────────────────────────────────
// Tries each model in the chain until one succeeds. Falls through on 422
// content-safety rejections (Veo's policy filter) so one bad prompt doesn't
// block the whole shot — it just gets rendered by the next model in chain.
async function submitShotWithChain(
  chain: string[],
  shotPrompt: string,
  aspectRatio: string,
  durationSeconds: number,
  shotOrder: number,
): Promise<{ request_id: string; model_used: string }> {
  let lastErr: unknown
  for (let i = 0; i < chain.length; i++) {
    const m = chain[i]
    const input = buildVideoInput(m, shotPrompt, aspectRatio, durationSeconds)
    try {
      const result = await submitWithRetry(m, input)
      if (result?.request_id) return { request_id: result.request_id, model_used: m }
    } catch (err: any) {
      lastErr = err
      const msg = String(err?.message || err)
      const status = err?.status ?? err?.statusCode ?? 0
      const isContentRejection =
        status === 422 ||
        msg.includes('Could not generate') ||
        msg.includes('invalid_request') ||
        msg.includes('Error validating')
      if (isContentRejection && i < chain.length - 1) {
        console.warn(`Shot ${shotOrder}: ${m} rejected (content safety), trying ${chain[i + 1]}`)
        continue
      }
      throw err
    }
  }
  throw lastErr ?? new Error(`All models rejected shot ${shotOrder}`)
}

// ────────────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id   || '').trim().slice(0, 36)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const shots = Array.isArray(body.shots)
    ? body.shots as Array<{
        order: number
        visual_prompt: string
        duration_seconds: number
        reference_image_ids?: string[]
        reference_image_urls?: string[]
        last_frame_url?: string  // set by process-video-clips after previous shot renders
      }>
    : null

  const visualContinuityAnchor = typeof body.visual_continuity_anchor === 'string'
    ? body.visual_continuity_anchor.trim()
    : ''

  const coverImageUrl = typeof body.cover_image_url === 'string'
    ? body.cover_image_url.trim()
    : ''

  // video_purpose selects the model family
  const rawPurpose = body.video_purpose || body.video_style || 'broll'
  const video_purpose = (
    ['broll', 'spokesperson', 'product_motion', 'artistic'].includes(rawPurpose) ? rawPurpose : 'broll'
  ) as VideoPurpose

  // tier controls quality vs cost
  const tier = (['production', 'test'].includes(body.tier) ? body.tier : 'production') as RouteTier

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  const brandImageUrls = brand ? getBrandImageUrls(brand) : []
  const hasBrandImages = brandImageUrls.length > 0

  const chain = videoModelChain({
    tier,
    video_purpose,
    has_brand_images: hasBrandImages,
    has_image_source: video_purpose === 'product_motion' && !!body.image_url,
  })

  const model = chain[0]
  const aspectRatio = String(body.platform || 'instagram').includes('linkedin') ? '16:9' : '9:16'

  // ── Multi-shot path: shots[] from the review page ──────────────────────
  if (shots && shots.length > 0) {
    // Build per-shot context for model routing and prompt enrichment.
    // Each shot gets its own chain based on whether it has reference images and
    // what kind (style-ref from picker, first-frame from cover, last-frame from prev clip).
    const shotsWithContext = shots.map((shot, idx) => {
      const refUrls: string[] = shot.reference_image_urls ?? []
      const hasRef = refUrls.length > 0 || !!shot.last_frame_url || (idx === 0 && !!coverImageUrl)

      let referenceMode: ReferenceMode | undefined
      let imageUrlForShot: string | undefined
      let referenceImageUrlsForShot: string[] | undefined

      if (shot.last_frame_url) {
        // Chain: use last frame of previous shot as starting image
        referenceMode = 'last-frame-chain'
        imageUrlForShot = shot.last_frame_url
      } else if (idx === 0 && coverImageUrl) {
        // First shot: use cover image as starting frame
        referenceMode = 'first-frame'
        imageUrlForShot = coverImageUrl
      } else if (refUrls.length > 1) {
        // Multiple brand refs → Seedance style-ref (aesthetic anchor)
        referenceMode = 'style-ref'
        referenceImageUrlsForShot = refUrls
      } else if (refUrls.length === 1) {
        // Single ref → i2v first-frame
        referenceMode = 'first-frame'
        imageUrlForShot = refUrls[0]
      }

      // Determine model family for prompt enhancer
      const shotChain = videoModelChain({
        tier,
        video_purpose,
        has_brand_images: hasBrandImages,
        has_image_source: false,
        has_reference: hasRef,
        reference_mode: referenceMode,
      })
      const primaryModel = shotChain[0]
      const modelFamily: 'veo' | 'kling' | 'seedance' | 'other' =
        primaryModel.startsWith('fal-ai/veo3')       ? 'veo' :
        primaryModel.includes('kling-video')          ? 'kling' :
        primaryModel.startsWith('bytedance/seedance') ? 'seedance' : 'other'

      // Build enriched prompt using the continuity anchor + brand signature
      const fullPrompt = visualContinuityAnchor
        ? buildReelShotPrompt(
            shot.visual_prompt || '',
            visualContinuityAnchor,
            brand ?? {},
            shot.order,
            shots.length,
            undefined,
            modelFamily,
          )
        : (() => {
            const hint = brand ? buildVideoShotHint(brand) : ''
            return hint ? `${(shot.visual_prompt || '').trim()}. ${hint}` : (shot.visual_prompt || '').trim()
          })()

      const isSpokesperson = video_purpose === 'spokesperson'

      return {
        shot,
        fullPrompt,
        chain: shotChain,
        extras: {
          imageUrl: imageUrlForShot,
          referenceImageUrls: referenceImageUrlsForShot,
          generateAudio: isSpokesperson,
        } as VideoInputExtras,
        referenceMode,
        hasRef,
      }
    })

    // Override submitShotWithChain to support per-shot extras
    async function submitShotWithExtras(
      shotCtx: typeof shotsWithContext[number],
    ): Promise<{ request_id: string; model_used: string }> {
      const { chain: shotChain, fullPrompt, shot, extras } = shotCtx
      let lastErr: unknown
      for (let i = 0; i < shotChain.length; i++) {
        const m = shotChain[i]
        const input = buildVideoInput(m, fullPrompt, aspectRatio, shot.duration_seconds || 5, extras)
        try {
          const result = await submitWithRetry(m, input)
          if (result?.request_id) return { request_id: result.request_id, model_used: m }
        } catch (err: any) {
          lastErr = err
          const msg = String(err?.message || err)
          const status = err?.status ?? err?.statusCode ?? 0
          const isContentRejection =
            status === 422 ||
            msg.includes('Could not generate') ||
            msg.includes('invalid_request') ||
            msg.includes('Error validating')
          if (isContentRejection && i < shotChain.length - 1) {
            console.warn(`Shot ${shot.order}: ${m} rejected (content safety), trying ${shotChain[i + 1]}`)
            continue
          }
          throw err
        }
      }
      throw lastErr ?? new Error(`All models rejected shot ${shotCtx.shot.order}`)
    }

    const submissions = await Promise.allSettled(
      shotsWithContext.map(ctx => submitShotWithExtras(ctx))
    )

    const clip_queue: Array<{
      request_id: string; order: number; model: string; duration_seconds: number; tier: string;
      prompt: string; aspect_ratio: string; fallback_chain: string[]
      reference_mode?: string; has_ref: boolean
    }> = []
    const errors: string[] = []

    submissions.forEach((res, idx) => {
      const { shot, fullPrompt, chain: shotChain, referenceMode, hasRef } = shotsWithContext[idx]
      if (res.status === 'fulfilled' && res.value?.request_id) {
        const usedIdx = shotChain.indexOf(res.value.model_used)
        clip_queue.push({
          request_id:       res.value.request_id,
          order:            shot.order,
          model:            res.value.model_used,
          duration_seconds: shot.duration_seconds,
          tier,
          prompt:           fullPrompt.slice(0, 600),
          aspect_ratio:     aspectRatio,
          fallback_chain:   shotChain.slice(usedIdx + 1),
          reference_mode:   referenceMode,
          has_ref:          hasRef,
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
        { error: `All clip submissions failed. Model: ${model}. ${errors.join(' · ')}` },
        { status: 500 }
      )
    }

    // Primary model for logging: the most-used model across shots
    const primaryModelForLog = clip_queue.length > 0 ? clip_queue[0].model : model
    const totalCost = clip_queue.reduce((sum, c) => sum + estimateVideoCost(c.model, c.duration_seconds || 5), 0)

    await supabase
      .from('content_items')
      .update({
        generation_tier: tier,
        assembly_manifest: {
          clip_queue,
          model:      primaryModelForLog,
          tier,
          video_purpose,
          visual_continuity_anchor: visualContinuityAnchor || null,
          submitted_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    try {
      await supabase.from('generation_jobs').insert({
        client_id, item_id,
        job_type:     'video_clips',
        model:        primaryModelForLog,
        provider:     'fal',
        tier,
        cost_eur:     totalCost,
        status:       'processing',
        triggered_by: body.triggered_by || 'operator',
      })
    } catch { /* non-critical */ }

    return NextResponse.json({
      success:    true,
      clip_queue,
      model:      primaryModelForLog,
      tier,
      video_purpose,
      errors:     errors.length > 0 ? errors : undefined,
      message:    `${clip_queue.length}/${shots.length} clips queued (${tier} tier, per-shot routing). Poll /api/content/generate-video/status.`,
    })
  }

  // ── Single-clip path: body.prompt or body.direction ──────────────────
  const duration_seconds = parseInt(body.duration_seconds) || 5
  const basePrompt = String(body.prompt || body.direction || '').trim().slice(0, 1000)
  const enrichedPrompt = brand ? buildBrandedVideoPrompt(basePrompt, brand) : basePrompt

  if (!enrichedPrompt) {
    return NextResponse.json({ error: 'prompt or direction is required for single-clip generation' }, { status: 400 })
  }

  // For product_motion with an existing image, pass it as image_url
  let imageUrl: string | undefined
  if (video_purpose === 'product_motion' && body.image_url) {
    imageUrl = body.image_url
  } else if (video_purpose === 'product_motion') {
    const { data: itemRow } = await supabase
      .from('content_items')
      .select('image_url')
      .eq('id', item_id)
      .single()
    imageUrl = itemRow?.image_url || undefined
  }

  const input = buildVideoInput(model, enrichedPrompt, aspectRatio, duration_seconds, { imageUrl })

  let request_id: string
  try {
    const result = await submitWithRetry(model, input)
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
