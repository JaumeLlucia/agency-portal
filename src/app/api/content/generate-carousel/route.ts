// src/app/api/content/generate-carousel/route.ts
//
// Generates a complete branded carousel in one request:
// 1. Claude generates structure (title, visual_series_anchor, caption, slides)
// 2. Each slide's image is generated in parallel using the series anchor
//    so all slides look like frames from the same photo essay
// 3. Full metadata (series anchor + per-slide image URLs) stored in content_items

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { fal } from '@fal-ai/client'
import {
  buildCarouselSystemPrompt,
  buildCarouselSlidePrompt,
  buildNegativePrompt,
  getBrandImageUrls,
  estimateCost,
  type Platform,
} from '@/lib/brand-prompt'
import { routeImageModel, estimateImageCost, toStandardAspectRatio, FAL_IMAGE_MODELS, type RoutingContext } from '@/lib/model-router'
import { pickReferenceImages, hydrateReferenceImages } from '@/lib/image-picker'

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

async function fetchImageAsBase64(url: string): Promise<{ data: string; media_type: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowed.includes(contentType.split(';')[0].trim())) return null
    const buffer = Buffer.from(await res.arrayBuffer())
    if (buffer.length > 5 * 1024 * 1024) return null
    return { data: buffer.toString('base64'), media_type: contentType.split(';')[0].trim() }
  } catch {
    return null
  }
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found')
}

export async function POST(req: NextRequest) {
  const body          = await req.json()
  const client_id     = String(body.client_id || '').trim().slice(0, 36)
  const item_id       = String(body.item_id || '').trim().slice(0, 36)
  const direction     = String(body.direction || '').trim().slice(0, 1000)
  const pillar        = String(body.pillar || '').trim().slice(0, 100)
  const slide_count   = Math.min(Math.max(parseInt(body.slide_count) || 5, 3), 10)
  const platform      = String(body.platform || 'instagram').trim() as Platform
  const client_tier   = String(body.client_tier || 'growth')
  const model_override = String(body.model_override || '').trim()
  const provided_reference_ids: string[] = Array.isArray(body.reference_image_ids)
    ? body.reference_image_ids.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 3)
    : []

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  // ── Step 1: Generate carousel structure via Claude ────────────────────────
  // Brand images are passed as vision inputs so Claude can see the actual brand
  // aesthetic when defining the visual_series_anchor — not just text descriptions.
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 4 })

  const systemPrompt = buildCarouselSystemPrompt(brand, slide_count, direction || undefined, pillar || undefined, platform)
  const userPrompt = `Create a ${slide_count}-slide carousel for ${platform}. Return only the JSON object.`

  // ── Reference image selection ─────────────────────────────────────────────
  // For carousels, pick images ONCE (coherent visual series across slides) using
  // the brief direction + pillar. The picked images are passed to fal.ai for
  // every slide and to Claude as vision inputs for the series anchor.
  let pickerResult: { ids: string[]; urls: string[]; reason: string } = {
    ids: [], urls: [], reason: '',
  }
  const carouselBrief = `${pillar ? `Pillar: ${pillar}\n` : ''}${direction || 'general brand carousel'}`

  if (provided_reference_ids.length > 0) {
    const hydrated = await hydrateReferenceImages(client_id, provided_reference_ids)
    pickerResult = { ...hydrated, reason: 'caller-provided ids' }
  } else {
    try {
      pickerResult = await pickReferenceImages({
        client_id,
        brief: carouselBrief,
        content_type: 'carousel',
        platform,
        max_picks: 3,
      })
    } catch (err: any) {
      console.error('[generate-carousel] picker failed:', err.message)
    }
  }

  // Use picked URLs as Claude vision inputs (better than legacy getBrandImageUrls)
  const brandImageUrls = pickerResult.urls.length > 0
    ? pickerResult.urls
    : getBrandImageUrls(brand)

  const fetchedImages = brandImageUrls.length > 0
    ? await Promise.all(brandImageUrls.map(fetchImageAsBase64))
    : []
  const imageBlocks: Anthropic.ImageBlockParam[] = fetchedImages
    .filter((img): img is NonNullable<typeof img> => img !== null)
    .map(img => ({
      type: 'image' as const,
      source: { type: 'base64' as const, media_type: img.media_type as any, data: img.data },
    }))

  const userContent: Anthropic.MessageParam['content'] = imageBlocks.length > 0
    ? [...imageBlocks, { type: 'text' as const, text: userPrompt }]
    : userPrompt

  let aiResponse: any
  try {
    aiResponse = await anthropic.messages.create({
      model: 'claude-opus-4-7',
      max_tokens: 3000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }],
    })
  } catch (err: any) {
    return NextResponse.json({ error: `Carousel AI generation failed: ${err.message}` }, { status: 500 })
  }

  const rawText = aiResponse.content[0].type === 'text' ? aiResponse.content[0].text : ''
  const inputTokens = aiResponse.usage.input_tokens
  const outputTokens = aiResponse.usage.output_tokens

  let parsed: any
  try {
    parsed = extractJSON(rawText)
  } catch {
    return NextResponse.json({ error: 'Failed to parse carousel structure from AI' }, { status: 500 })
  }

  if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    return NextResponse.json({ error: 'AI returned no slides' }, { status: 500 })
  }

  // Extract the visual series anchor — defines the shared visual world for all slides
  const visualSeriesAnchor: string = parsed.visual_series_anchor?.trim() || ''

  // ── Step 2: Generate images in parallel using the series anchor ───────────
  // Each slide prompt is anchored to the shared visual world so all 5 slides
  // look like frames from the same photo essay, not 5 unrelated AI images.
  const negativePrompt = buildNegativePrompt(brand)
  const imageSize = platform === 'tiktok' ? 'portrait_16_9' : 'square_hd'

  // Route image model — carousel slides always use flux-pro for consistency unless overridden
  const slideRoutingCtx: RoutingContext = {
    content_type: 'carousel',
    platform,
    client_tier,
    has_brand_images: brandImageUrls.length > 0,
    brand_image_count: brandImageUrls.length,
  }
  const slideRoute = routeImageModel(slideRoutingCtx)
  const imageModel = model_override || slideRoute.model
  const slideReferenceUrl = brandImageUrls[0] || null
  const usesReference = slideRoute.mode !== 'text-to-image' && Boolean(slideReferenceUrl)

  const imageResults = await Promise.allSettled(
    parsed.slides.map(async (slide: any, i: number) => {
      if (!slide.image_prompt) return { ...slide, image_url: null }

      const imagePrompt = buildCarouselSlidePrompt(
        slide.image_prompt,
        visualSeriesAnchor,
        brand,
        i + 1,
        parsed.slides.length
      )

      try {
        // Build model-specific input: nano-banana uses aspect_ratio + resolution,
        // FLUX-family uses image_size + guidance params, Kontext requires image_url
        const isNanaBanana = imageModel.startsWith('fal-ai/nano-banana')
        const isKontext = imageModel.includes('kontext')
        const slideAspect = toStandardAspectRatio(platform, 'carousel')

        let slideInput: Record<string, any>
        if (isKontext && slideReferenceUrl) {
          slideInput = {
            prompt: imagePrompt,
            image_url: slideReferenceUrl,
            aspect_ratio: slideAspect,
            guidance_scale: 3.5,
            num_images: 1,
            output_format: 'jpeg',
          }
        } else if (isNanaBanana) {
          slideInput = {
            prompt: imagePrompt,
            aspect_ratio: slideAspect,
            resolution: (client_tier === 'pro') ? '4K' : '2K',
            num_images: 1,
            output_format: 'jpeg',
          }
          // nano-banana edit accepts an image_url for the reference
          if (imageModel.includes('/edit') && slideReferenceUrl) {
            slideInput.image_url = slideReferenceUrl
          }
        } else {
          slideInput = {
            prompt: imagePrompt,
            negative_prompt: negativePrompt,
            image_size: imageSize,
            num_images: 1,
            num_inference_steps: 25,
            guidance_scale: 3.5,
            enable_safety_checker: true,
          }
        }
        const falResult: any = await fal.run(imageModel as any, { input: slideInput })

        const imageUrl = falResult?.data?.images?.[0]?.url ?? falResult?.images?.[0]?.url
        if (!imageUrl) return { ...slide, image_url: null }

        // Persist to Supabase Storage (fal.ai URLs expire after ~1h)
        const imageRes = await fetch(imageUrl)
        const buffer = Buffer.from(await imageRes.arrayBuffer())
        const filename = `${client_id}/${item_id}-slide-${i + 1}-${Date.now()}.jpg`

        const { error: uploadErr } = await supabase.storage
          .from('content-images')
          .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })

        if (uploadErr) return { ...slide, image_url: imageUrl }

        const { data: pub } = supabase.storage
          .from('content-images')
          .getPublicUrl(filename)

        return { ...slide, image_url: pub.publicUrl }
      } catch {
        return { ...slide, image_url: null }
      }
    })
  )

  const completedSlides = imageResults.map((r, i) =>
    r.status === 'fulfilled' ? r.value : { ...parsed.slides[i], image_url: null }
  )

  // ── Step 3: Persist to content_items ─────────────────────────────────────
  // Metadata shape matches context spec:
  // { visual_series_anchor, slides: [{ slide_number, headline, body, image_prompt, image_url }] }
  const metadata = {
    visual_series_anchor: visualSeriesAnchor,
    slides: completedSlides.map((slide: any) => ({
      slide_number: slide.order,
      headline: slide.headline,
      body: slide.body || null,
      image_prompt: slide.image_prompt,
      image_url: slide.image_url || null,
      cta: slide.cta || null,
    })),
  }

  await supabase
    .from('content_items')
    .update({
      caption:    parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:   Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_url:  completedSlides[0]?.image_url || null,   // cover = slide 1
      metadata:   metadata,
      status:     'in_review',
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  const textCost = estimateCost('claude', inputTokens, outputTokens)
  const successfulImages = completedSlides.filter((s: any) => s.image_url).length
  const imageCost = successfulImages * estimateImageCost(imageModel)
  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type: 'carousel',
      model: 'claude-opus-4-7',
      image_model: imageModel,
      image_mode: slideRoute.mode,
      routing_reason: `tier=${client_tier} brand_images=${brandImageUrls.length} slides=${completedSlides.length} reference=${usesReference}`,
      reference_image_ids: pickerResult.ids.length > 0 ? pickerResult.ids : null,
      image_picker_reason: pickerResult.reason || null,
      cost_eur: textCost + imageCost,
      status: 'completed',
      triggered_by: body.triggered_by || 'operator',
    })
  } catch { /* non-critical */ }

  const failedImages = completedSlides.filter((s: any) => !s.image_url).length

  return NextResponse.json({
    title:                parsed.title,
    visual_series_anchor: visualSeriesAnchor,
    caption:              parsed.caption,
    hashtags:             parsed.hashtags,
    slides:               completedSlides,
    total_slides:         completedSlides.length,
    failed_images:        failedImages,
    cost_eur:             textCost + imageCost,
    image_model_used:     imageModel,
    image_mode_used:      slideRoute.mode,
    reference_image_ids:  pickerResult.ids,
    picker_reason:        pickerResult.reason,
  })
}
