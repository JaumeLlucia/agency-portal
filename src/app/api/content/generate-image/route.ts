import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildBrandedImagePrompt, buildCarouselSlidePrompt, buildNegativePrompt, getBrandImageUrls } from '@/lib/brand-prompt'
import {
  routeImageModel,
  estimateImageCost,
  toStandardAspectRatio,
  toIdeogramAspectRatio,
  toLegacyFluxImageSize,
  FAL_IMAGE_MODELS,
  type RoutingContext,
} from '@/lib/model-router'
import { pickReferenceImages, hydrateReferenceImages } from '@/lib/image-picker'
import { verifyOperatorAccess } from '@/lib/publish-auth'

export const maxDuration = 60

fal.config({ credentials: process.env.FAL_API_KEY! })

function getSupabase() { return createServiceClient() }

/**
 * Builds the fal.ai input object appropriate for the selected model family.
 *
 * Nano Banana Pro/Edit supports native multi-image mode via `image_urls` (array).
 * When multiple brand reference images are provided (logo + product, etc.), they
 * are all passed to the model. The prompt references each by position number so
 * the model understands the role of each image ("image 1 is the logo, image 2 is
 * the product scene"). This mirrors what fal.ai's own sandbox calls "Edit Multi Images".
 */
function buildFalInput(params: {
  model: string
  mode: string
  enrichedPrompt: string
  negativePrompt: string
  platform: string
  content_type: string
  client_tier: string
  referenceImageUrls: string[]   // all picked brand assets in order
}): Record<string, any> {
  const { model, mode, enrichedPrompt, negativePrompt, platform, content_type, client_tier, referenceImageUrls } = params

  // ── Nano Banana Pro & Edit ───────────────────────────────────────────────
  if (model.startsWith('fal-ai/nano-banana')) {
    const input: Record<string, any> = {
      prompt: enrichedPrompt,
      aspect_ratio: toStandardAspectRatio(platform, content_type),
      resolution: client_tier === 'pro' ? '4K' : '2K',
      num_images: 1,
      output_format: 'jpeg',
    }
    if (mode !== 'text-to-image' && referenceImageUrls.length > 0) {
      // nano-banana-pro/edit requires image_urls (array) even for a single image —
      // this forces multi-image compositing mode (fresh generation that blends brand
      // elements in), NOT single-image-edit mode (which derives output from one ref).
      // nano-banana-pro (base) accepts image_url (singular) for a single reference.
      if (!model.endsWith('/edit') && referenceImageUrls.length === 1) {
        input.image_url = referenceImageUrls[0]
      } else {
        input.image_urls = referenceImageUrls
      }
    }
    return input
  }

  // ── FLUX.1 Kontext [pro] — single reference edit ─────────────────────────
  if (model.includes('kontext')) {
    return {
      prompt: enrichedPrompt,
      image_url: referenceImageUrls[0] ?? null,
      guidance_scale: 3.5,
      num_images: 1,
      output_format: 'jpeg',
      aspect_ratio: toStandardAspectRatio(platform, content_type),
    }
  }

  // ── Ideogram V3 — text-in-image ──────────────────────────────────────────
  if (model.includes('ideogram')) {
    return {
      prompt: enrichedPrompt,
      aspect_ratio: toIdeogramAspectRatio(platform, content_type),
      rendering_speed: 'QUALITY',
      num_images: 1,
    }
  }

  // ── FLUX.2 [pro] — photorealism ──────────────────────────────────────────
  if (model.includes('flux-2-pro') || model.includes('flux-pro/v1.1')) {
    return {
      prompt: enrichedPrompt,
      negative_prompt: negativePrompt,
      image_size: toLegacyFluxImageSize(platform, content_type),
      num_images: 1,
      guidance_scale: 3.5,
      num_inference_steps: 28,
      enable_safety_checker: true,
    }
  }

  // ── Legacy FLUX fallback ──────────────────────────────────────────────────
  const isPro = !model.includes('schnell')
  return {
    prompt: enrichedPrompt,
    negative_prompt: isPro ? negativePrompt : undefined,
    image_size: toLegacyFluxImageSize(platform, content_type),
    num_images: 1,
    enable_safety_checker: true,
    ...(isPro ? { guidance_scale: 3.5, num_inference_steps: 28 } : { num_inference_steps: 4 }),
  }
}

/**
 * Runs a fal.ai model with retry + exponential backoff on transient failures.
 *
 * fal.ai returns HTTP 429 when the account's concurrency / rate limit is hit — a
 * single calendar-wide "generate all" can easily trip this. Without retry those
 * requests surfaced as hard 500s and the content item was left with no image.
 * We retry 429, 5xx, and network blips with backoff (honoring Retry-After when
 * present); 4xx input errors fail fast. Total worst-case backoff (~1+2+4s) fits
 * comfortably inside the route's 60s maxDuration.
 */
async function runFalWithRetry(model: string, input: Record<string, any>, maxAttempts = 4): Promise<any> {
  let lastErr: any
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fal.run(model as any, { input })
    } catch (err: any) {
      lastErr = err
      const status: number | undefined = err?.status ?? err?.response?.status
      const isNetwork = status === undefined &&
        /fetch failed|network|ECONNRESET|ETIMEDOUT|socket hang up|EAI_AGAIN/i.test(err?.message || '')
      const retriable = status === 429 || (typeof status === 'number' && status >= 500) || isNetwork
      if (!retriable || attempt === maxAttempts) throw err

      const retryAfterHeader = Number(err?.headers?.['retry-after'] ?? err?.response?.headers?.['retry-after'])
      const backoffMs = Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
        ? Math.min(retryAfterHeader * 1000, 10_000)
        : Math.min(8000, 2 ** (attempt - 1) * 1000) + Math.floor(Math.random() * 300)

      console.warn(`[generate-image] fal.ai ${status ?? 'network'} on attempt ${attempt}/${maxAttempts}; retrying in ${backoffMs}ms`)
      await new Promise((r) => setTimeout(r, backoffMs))
    }
  }
  throw lastErr
}

export async function POST(req: NextRequest) {
  if (!(await verifyOperatorAccess(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()

  const item_id       = String(body.item_id || '').trim().slice(0, 36) || null
  const client_id     = String(body.client_id || '').trim().slice(0, 36)
  const prompt        = String(body.prompt || '').trim().slice(0, 4000)
  const platform      = String(body.platform || '').trim().slice(0, 20)
  const content_type  = String(body.content_type || 'post').trim().slice(0, 20)
  const quality       = body.quality === 'pro' ? 'pro' : 'schnell'
  const client_tier   = String(body.client_tier || (quality === 'pro' ? 'growth' : 'starter'))
  const model_override = String(body.model_override || '').trim()
  const series_anchor  = String(body.series_anchor || '').trim()
  const slide_number   = parseInt(body.slide_number) || 1
  const slide_index    = body.slide_index !== undefined ? parseInt(body.slide_index) : null
  // Optional routing hints from operator or n8n
  const needs_text_explicit = Boolean(body.needs_text)
  // Original revision notes — passed directly so we can detect text requests even
  // when Claude rephrases them differently in the image_prompt.
  const revision_notes_raw = String(body.revision_notes || '').trim()
  // Auto-detect text-in-image intent from the prompt or revision notes.
  // "text hook" is common in revision notes like "Add text hook to the image '...'"
  const textKeywords = /\b(text overlay|text hook|hook text|typography|tagline as text|readable text|text on image|bold text|show text|add text|include text|overlay text|legible text|text in image|with text|hook on image)\b/i
  const needs_text_overlay = needs_text_explicit
    || textKeywords.test(prompt)
    || textKeywords.test(revision_notes_raw)
  const is_photorealistic  = Boolean(body.is_photorealistic)
  // New: smart reference image injection
  // - If caller provides reference_image_ids → hydrate them
  // - If not, call the picker automatically using the brief
  // - If the brand_image_assets table is empty → fall back to legacy brand_profiles.brand_images
  const provided_reference_ids: string[] = Array.isArray(body.reference_image_ids)
    ? body.reference_image_ids.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 3)
    : []
  const skip_picker = body.skip_picker === true

  if (!client_id || !prompt) {
    return NextResponse.json({ error: 'client_id and prompt are required' }, { status: 400 })
  }

  const supabase = getSupabase()

  // Auto-resolve client tier when not provided — WF-GEN and runDirect don't
  // always pass it, which caused routeImageModel to always pick text-to-image.
  const tierFromBody = String(body.client_tier || '').trim()
  let resolvedClientTier = tierFromBody
  if (!tierFromBody) {
    const { data: clientRow } = await supabase
      .from('clients')
      .select('tier')
      .eq('id', client_id)
      .maybeSingle()
    resolvedClientTier = clientRow?.tier || client_tier
  }

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  // ── Reference image selection ─────────────────────────────────────────────
  // All picked brand assets are passed to fal.ai as image_urls array.
  // Logos (is_default) come first so the prompt can reference them by position.
  let pickerResult: { ids: string[]; urls: string[]; reason: string; assets: any[] } = {
    ids: [], urls: [], reason: '', assets: [],
  }

  if (provided_reference_ids.length > 0) {
    const hydrated = await hydrateReferenceImages(client_id, provided_reference_ids)
    pickerResult = { ...hydrated, reason: 'caller-provided ids' }
  } else if (!skip_picker) {
    try {
      pickerResult = await pickReferenceImages({
        client_id,
        brief: prompt,
        content_type,
        platform,
        max_picks: 3,
      })
    } catch (err: any) {
      console.error('[generate-image] picker failed:', err.message)
    }
  }

  // Legacy fallback when brand_image_assets library is empty
  const legacyUrls = (pickerResult.urls.length === 0 && brand) ? getBrandImageUrls(brand) : []
  const allReferenceUrls = pickerResult.urls.length > 0 ? pickerResult.urls : legacyUrls

  const hasBrandImages = allReferenceUrls.length > 0
  const brandImageCount = allReferenceUrls.length

  // Build routing context and select model
  const routingCtx: RoutingContext = {
    content_type,
    platform,
    client_tier: resolvedClientTier,
    has_brand_images: hasBrandImages,
    brand_image_count: brandImageCount,
    needs_text_overlay,
    is_photorealistic,
  }
  const routeResult = routeImageModel(routingCtx)

  // model_override from n8n or UI takes precedence.
  // needs_text_overlay also overrides brand image compositing — Ideogram V3 must be
  // used for readable text and it doesn't support image_url inputs anyway, so brand
  // references can't be composited at the same time. routeResult already reflects
  // this (Ideogram is returned when needs_text_overlay=true), but we guard here too
  // so any future change to routeImageModel doesn't silently break text routing.
  const selectedModel = model_override
    || (hasBrandImages && !needs_text_overlay ? FAL_IMAGE_MODELS.EDIT : routeResult.model)
  const selectedMode = (hasBrandImages && !needs_text_overlay)
    ? (brandImageCount >= 2 ? 'reference-composite' : 'reference-edit')
    : routeResult.mode

  // Build fully brand-aware image prompt
  const enrichedPrompt = brand
    ? (series_anchor
        ? buildCarouselSlidePrompt(prompt, series_anchor, brand, slide_number, 5)
        : buildBrandedImagePrompt(prompt, brand, platform, content_type))
    : `${prompt}, professional photography, authentic, high quality`

  const negativePrompt = brand
    ? buildNegativePrompt(brand)
    : 'stock photo, generic, watermark, text, artificial lighting, overprocessed'

  // Kontext requires at least one image — fall back to default if none available
  const effectiveModel = (selectedModel === FAL_IMAGE_MODELS.KONTEXT && allReferenceUrls.length === 0)
    ? FAL_IMAGE_MODELS.DEFAULT
    : selectedModel
  const effectiveMode = (effectiveModel !== selectedModel) ? 'text-to-image' : selectedMode

  const falInput = buildFalInput({
    model: effectiveModel,
    mode: effectiveMode,
    enrichedPrompt,
    negativePrompt,
    platform,
    content_type,
    client_tier: resolvedClientTier,
    referenceImageUrls: allReferenceUrls,
  })

  let falResult: any
  let fallbackModelUsed = false
  try {
    falResult = await runFalWithRetry(effectiveModel, falInput)
  } catch (primaryErr: any) {
    // Primary model failed — attempt the simplest fallback model (text-to-image, no
    // reference images) before returning a hard error. Skipped if the primary already
    // was the default model (can't fall back to yourself).
    const fallbackModel = FAL_IMAGE_MODELS.DEFAULT
    if (effectiveModel !== fallbackModel) {
      console.warn(`[generate-image] ${effectiveModel} failed — falling back to ${fallbackModel}`)
      try {
        const fallbackInput = buildFalInput({
          model: fallbackModel,
          mode: 'text-to-image',
          enrichedPrompt,
          negativePrompt,
          platform,
          content_type,
          client_tier: resolvedClientTier,
          referenceImageUrls: [],
        })
        falResult = await runFalWithRetry(fallbackModel, fallbackInput, 2)
        fallbackModelUsed = true
      } catch (fallbackErr: any) {
        // Both primary and fallback failed
        const status: number | undefined = primaryErr?.status ?? primaryErr?.response?.status
        const isRate = status === 429
        return NextResponse.json(
          { error: `Image generation failed (primary + fallback): ${primaryErr.message}` },
          { status: isRate ? 429 : 500 }
        )
      }
    } else {
      const status: number | undefined = primaryErr?.status ?? primaryErr?.response?.status
      const isRate = status === 429
      return NextResponse.json(
        { error: `Image generation failed${isRate ? ' (rate limited after retries)' : ''}: ${primaryErr.message}` },
        { status: isRate ? 429 : 500 }
      )
    }
  }

  const usedModel = fallbackModelUsed ? FAL_IMAGE_MODELS.DEFAULT : effectiveModel
  const usedMode  = fallbackModelUsed ? 'text-to-image' : effectiveMode

  const imageUrl = falResult?.data?.images?.[0]?.url ?? falResult?.images?.[0]?.url
  if (!imageUrl) {
    return NextResponse.json({ error: 'No image returned from fal.ai' }, { status: 500 })
  }

  // Download and store in Supabase Storage
  let storedUrl = imageUrl
  try {
    const imageRes = await fetch(imageUrl)
    const buffer = Buffer.from(await imageRes.arrayBuffer() as ArrayBuffer)
    // Random suffix so file paths can't be guessed from (client_id, item_id) alone.
    const suffix = crypto.randomUUID().slice(0, 8)
    const filename = `${client_id}/${item_id || 'temp'}-${Date.now()}-${suffix}.jpg`

    const { error: uploadError } = await supabase.storage
      .from('content-images')
      .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })

    if (!uploadError) {
      const { data: publicUrl } = supabase.storage.from('content-images').getPublicUrl(filename)
      storedUrl = publicUrl.publicUrl
    }
  } catch {
    storedUrl = imageUrl
  }

  if (item_id) {
    if (slide_index !== null && slide_index >= 0) {
      const { data: existing } = await supabase
        .from('content_items')
        .select('metadata, image_url')
        .eq('id', item_id)
        .single()

      const meta = typeof existing?.metadata === 'string'
        ? (() => { try { return JSON.parse(existing.metadata) } catch { return {} } })()
        : (existing?.metadata || {})

      if (Array.isArray(meta.slides) && meta.slides[slide_index] !== undefined) {
        meta.slides[slide_index] = { ...meta.slides[slide_index], image_url: storedUrl }
      }

      await supabase
        .from('content_items')
        .update({
          ...(slide_index === 0 ? { image_url: storedUrl } : {}),
          metadata: meta,
          image_model: usedModel,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item_id)
    } else {
      await supabase
        .from('content_items')
        .update({
          image_url: storedUrl,
          image_model: usedModel,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item_id)
    }

    try {
      await supabase.from('generation_jobs').insert({
        client_id,
        item_id,
        job_type: 'image_generation',
        model: usedModel,
        image_model: usedModel,
        image_mode: usedMode,
        routing_reason: `tier=${resolvedClientTier} ref_imgs=${allReferenceUrls.length} mode=${usedMode} content=${content_type}${fallbackModelUsed ? ' [fallback]' : ''}`,
        reference_image_ids: pickerResult.ids.length > 0 ? pickerResult.ids : null,
        image_picker_reason: pickerResult.reason || null,
        cost_eur: estimateImageCost(usedModel),
        fallback_used: fallbackModelUsed,
        status: 'completed',
        triggered_by: body.triggered_by || 'operator',
      })
    } catch { /* non-critical */ }
  }

  return NextResponse.json({
    image_url: storedUrl,
    model_used: usedModel,
    mode_used: usedMode,
    fallback_used: fallbackModelUsed,
    prompt_used: enrichedPrompt,
    negative_prompt_used: negativePrompt,
    reference_image_used: usedMode !== 'text-to-image' ? (allReferenceUrls[0] || null) : null,
    reference_image_ids: pickerResult.ids,
    picker_reason: pickerResult.reason,
  })
}
