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
//     input:  { prompt, aspect_ratio, resolution, duration (number), audio_enabled }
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
import { buildBrandedVideoPrompt, buildVideoShotHint, getBrandImageUrls } from '@/lib/brand-prompt'
import {
  videoModelChain,
  FAL_VIDEO_MODELS,
  estimateVideoCost,
  type RouteTier,
  type VideoPurpose,
} from '@/lib/model-router'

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

// ─── Model-specific input builder ───────────────────────────────────────────
// Each fal.ai model family uses different parameter names and value types.
// Using wrong params causes silent failures or 422 errors.
// Sources: fal.ai model pages verified May 2026.

// Veo 3.1 only accepts specific duration strings: '4s', '6s', '8s'.
// Map any raw second value to the nearest allowed bucket.
function toVeoDuration(seconds: number): '4s' | '6s' | '8s' {
  if (seconds <= 4) return '4s'
  if (seconds <= 6) return '6s'
  return '8s'
}

// Prompt character limits per model family.
// Veo 3.1 is the most restrictive — the 422 "Error validating the input" error
// occurs when the prompt (after brand enrichment) exceeds the model's limit.
// Claude's visual_prompt per shot is already 150-350 chars; enrichment can push
// total to 2000+ chars which Veo 3.1 rejects.
const PROMPT_MAX: Record<string, number> = {
  veo:       750,    // fal-ai/veo3.1 — conservative safe limit
  seedance: 1800,
  kling:    1800,
  ltx:      1000,
  default:  1500,
}

function truncateForModel(model: string, prompt: string): string {
  const limit =
    model.startsWith('fal-ai/veo3')       ? PROMPT_MAX.veo :
    model.startsWith('bytedance/seedance') ? PROMPT_MAX.seedance :
    model.includes('kling-video')          ? PROMPT_MAX.kling :
    model.includes('ltx-video')            ? PROMPT_MAX.ltx :
    PROMPT_MAX.default
  return prompt.slice(0, limit)
}

function buildVideoInput(
  model: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  extras: { imageUrl?: string; referenceImageUrl?: string } = {}
): Record<string, unknown> {
  const clampedDuration = Math.min(Math.max(durationSeconds, 3), 8)
  const safePrompt = truncateForModel(model, prompt)

  // Veo 3.1 — Google's flagship, native audio, 1080p
  // duration must be '4s', '6s', or '8s' — the API rejects anything else
  if (model.startsWith('fal-ai/veo3')) {
    return {
      prompt:        safePrompt,
      aspect_ratio:  aspectRatio,
      resolution:    '1080p',
      duration:      toVeoDuration(clampedDuration), // '4s' | '6s' | '8s'
      audio_enabled: true,
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  // Seedance 2.0 — director camera control, 9:16 fully documented
  if (model.startsWith('bytedance/seedance')) {
    return {
      prompt:         safePrompt,
      aspect_ratio:   aspectRatio,
      resolution:     '720p',
      duration:       clampedDuration,
      generate_audio: true,
    }
  }

  // Kling — duration must be a string, supports negative_prompt
  if (model.includes('kling-video')) {
    const base: Record<string, unknown> = {
      prompt:          safePrompt,
      aspect_ratio:    aspectRatio,
      duration:        String(Math.min(Math.max(durationSeconds, 3), 10)),
      negative_prompt: 'blur, distort, low quality, watermark, text overlay, generic stock footage, AI artifact',
    }
    if (extras.imageUrl) base.image_url = extras.imageUrl
    return base
  }

  // HappyHorse (spokesperson lip-sync)
  if (model.includes('happy-horse')) {
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     String(durationSeconds),
      ...(extras.referenceImageUrl ? { reference_image_url: extras.referenceImageUrl } : {}),
    }
  }

  // LTX Video — pipeline-test tier ($0.02/clip)
  if (model.includes('ltx-video')) {
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     durationSeconds,
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  // Generic fallback
  return { prompt: safePrompt, aspect_ratio: aspectRatio, duration: durationSeconds }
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
    ? body.shots as Array<{ order: number; visual_prompt: string; duration_seconds: number }>
    : null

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
    // Claude's visual_prompt already has the full brand-aware shot direction
    // (generated with the brand system prompt). We add ONLY a short color/style
    // hint — NOT the full buildBrandedVideoPrompt which inflates prompts to
    // 2000+ chars and causes Veo 3.1 422 "Error validating the input" errors.
    const brandHint = brand ? buildVideoShotHint(brand) : ''

    const submissions = await Promise.allSettled(
      shots.map(shot => {
        const shotPrompt = shot.visual_prompt || ''
        // Combine shot direction + short brand hint (separator '. ' avoids run-ons)
        const fullPrompt = brandHint
          ? `${shotPrompt.trim()}. ${brandHint}`
          : shotPrompt.trim()

        const input = buildVideoInput(model, fullPrompt, aspectRatio, shot.duration_seconds || 5)

        return fal.queue.submit(model as any, { input }) as Promise<{ request_id: string }>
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
        { error: `All clip submissions failed. Model: ${model}. ${errors.join(' · ')}` },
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
    const result = await fal.queue.submit(model as any, { input }) as { request_id: string }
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
