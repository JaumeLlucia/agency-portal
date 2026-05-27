// src/app/api/content/generate-carousel/route.ts
//
// Phase 1 (synchronous, ~20s): Claude generates structure, text is stored, response returned.
// Phase 2 (background via after()): Images generated in parallel, DB updated when done.
// This split prevents n8n/Vercel timeouts — the caller gets a fast 200 OK.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest, after } from 'next/server'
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

export const maxDuration = 300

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

  const [{ data: brand }, { data: existingItem }] = await Promise.all([
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_items').select('revision_notes').eq('id', item_id).single(),
  ])

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  // Prefer explicit body param (UI regenerate path); fall back to DB value (WF-GEN path)
  const revisionNotes = String(body.revision_notes || '').trim().slice(0, 1000)
    || (existingItem as any)?.revision_notes?.trim() || ''

  // ── Step 1: Generate carousel structure via Claude ────────────────────────
  // Brand images are passed as vision inputs so Claude can see the actual brand
  // aesthetic when defining the visual_series_anchor — not just text descriptions.
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 4 })

  const systemPrompt = buildCarouselSystemPrompt(brand, slide_count, direction || undefined, pillar || undefined, platform)
  const revisionBlock = revisionNotes
    ? `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nREVISION INSTRUCTIONS — THIS IS A REVISED VERSION\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nThe previous version was rejected. You MUST address ALL of the following feedback in your new output:\n\n${revisionNotes}\n\nDo not produce any content that ignores these points.`
    : ''
  const userPrompt = `Create a ${slide_count}-slide carousel for ${platform}. Return only the JSON object.${revisionBlock}`

  // ── Reference image selection ─────────────────────────────────────────────
  // Pick images once — used for both Claude's vision context and fal.ai generation.
  // All picked images (logo + product + etc.) are passed to fal.ai as image_urls array.
  let pickerResult: { ids: string[]; urls: string[]; reason: string; assets: any[] } = {
    ids: [], urls: [], reason: '', assets: [],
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

  // All reference images go to both Claude and fal.ai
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
      // 5 slides × ~120-word image_prompt + visual_series_anchor + caption/hashtags + JSON overhead
      // can reach ~2500 tokens. 5000 leaves comfortable headroom to prevent mid-JSON truncation.
      max_tokens: 5000,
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
    console.error('[generate-carousel] JSON parse failed. stop_reason:', aiResponse.stop_reason, 'raw (first 500):', rawText.slice(0, 500))
    return NextResponse.json({ error: 'Failed to parse carousel structure from AI' }, { status: 500 })
  }

  if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    return NextResponse.json({ error: 'AI returned no slides' }, { status: 500 })
  }

  // Extract the visual series anchor — defines the shared visual world for all slides
  const visualSeriesAnchor: string = parsed.visual_series_anchor?.trim() || ''

  // ── Image model routing (computed before response, used in background) ─────
  const negativePrompt = buildNegativePrompt(brand)
  const imageSize = platform === 'tiktok' ? 'portrait_16_9' : 'square_hd'

  const slideRoutingCtx: RoutingContext = {
    content_type: 'carousel',
    platform,
    client_tier,
    has_brand_images: brandImageUrls.length > 0,
    brand_image_count: brandImageUrls.length,
  }
  const slideRoute = routeImageModel(slideRoutingCtx)
  // When reference images exist, always use nano-banana-pro/edit for multi-image support
  const imageModel = model_override || (brandImageUrls.length > 0 ? FAL_IMAGE_MODELS.EDIT : slideRoute.model)
  const slideMode = brandImageUrls.length > 0
    ? (brandImageUrls.length >= 2 ? 'reference-composite' : 'reference-edit')
    : slideRoute.mode
  const usesReference = slideMode !== 'text-to-image' && brandImageUrls.length > 0
  const textCost = estimateCost('claude', inputTokens, outputTokens)

  // ── Step 2: Persist text structure immediately (status → in_review) ────────
  // Images are generated in the background after the response is sent.
  // The operator can review the carousel structure + captions while images load.
  const initialMetadata = {
    visual_series_anchor: visualSeriesAnchor,
    slides: parsed.slides.map((slide: any) => ({
      slide_number: slide.slide_number ?? slide.order,
      headline: slide.headline,
      body: slide.body || null,
      image_prompt: slide.image_prompt,
      image_url: null,
      cta: slide.cta || null,
    })),
  }

  await supabase
    .from('content_items')
    .update({
      caption:    parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:   Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      metadata:   initialMetadata,
      status:     'in_review',
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // ── Step 3: Generate images in background after response is sent ──────────
  // `after()` runs after the HTTP response is flushed. The Vercel function keeps
  // running (up to maxDuration) so images are generated and saved without the
  // caller waiting. This keeps n8n round-trip time to ~20s instead of 3+ minutes.
  after(async () => {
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
          const isNanaBanana = imageModel.startsWith('fal-ai/nano-banana')
          const isKontext = imageModel.includes('kontext')
          const slideAspect = toStandardAspectRatio(platform, 'carousel')

          let slideInput: Record<string, any>
          if (isNanaBanana && brandImageUrls.length > 0) {
            // Multi-image compositing: pass all reference images (logo + product + etc.).
            // /edit model always receives image_urls (array) even for 1 image — this forces
            // compositing mode (fresh scene with brand elements blended in) rather than
            // single-image-edit mode (which derives the output from the reference image).
            slideInput = {
              prompt: imagePrompt,
              aspect_ratio: slideAspect,
              resolution: (client_tier === 'pro') ? '4K' : '2K',
              num_images: 1,
              output_format: 'jpeg',
              ...((!imageModel.endsWith('/edit') && brandImageUrls.length === 1)
                ? { image_url: brandImageUrls[0] }
                : { image_urls: brandImageUrls }),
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

          const imageRes = await fetch(imageUrl)
          const buffer = Buffer.from(await imageRes.arrayBuffer() as ArrayBuffer)
          const filename = `${client_id}/${item_id}-slide-${i + 1}-${Date.now()}.jpg`

          const { error: uploadErr } = await supabase.storage
            .from('content-images')
            .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })

          if (uploadErr) return { ...slide, image_url: imageUrl }

          const { data: pub } = supabase.storage.from('content-images').getPublicUrl(filename)
          return { ...slide, image_url: pub.publicUrl }
        } catch {
          return { ...slide, image_url: null }
        }
      })
    )

    const completedSlides = imageResults.map((r, i) =>
      r.status === 'fulfilled' ? r.value : { ...parsed.slides[i], image_url: null }
    )

    const finalMetadata = {
      visual_series_anchor: visualSeriesAnchor,
      slides: completedSlides.map((slide: any) => ({
        slide_number: slide.slide_number ?? slide.order,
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
        image_url:  completedSlides[0]?.image_url || null,
        metadata:   finalMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    const successfulImages = completedSlides.filter((s: any) => s.image_url).length
    const imageCost = successfulImages * estimateImageCost(imageModel)
    try {
      await supabase.from('generation_jobs').insert({
        client_id, item_id,
        job_type: 'carousel',
        model: 'claude-opus-4-7',
        image_model: imageModel,
        image_mode: slideRoute.mode,
        routing_reason: `tier=${client_tier} ref_imgs=${brandImageUrls.length} mode=${slideMode} slides=${completedSlides.length}`,
        reference_image_ids: pickerResult.ids.length > 0 ? pickerResult.ids : null,
        image_picker_reason: pickerResult.reason || null,
        cost_eur: textCost + imageCost,
        status: 'completed',
        triggered_by: body.triggered_by || 'operator',
      })
    } catch { /* non-critical */ }
  })

  // Return immediately — images will appear in the DB within the next 1-3 minutes
  return NextResponse.json({
    title:                parsed.title,
    visual_series_anchor: visualSeriesAnchor,
    caption:              parsed.caption,
    hashtags:             parsed.hashtags,
    slides:               parsed.slides,
    total_slides:         parsed.slides.length,
    cost_eur:             textCost,
    image_model_used:     imageModel,
    image_mode_used:      slideRoute.mode,
    reference_image_ids:  pickerResult.ids,
    picker_reason:        pickerResult.reason,
  })
}
