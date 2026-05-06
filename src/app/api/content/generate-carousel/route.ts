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
  estimateCost,
  type Platform,
} from '@/lib/brand-prompt'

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

function isTransientError(err: any): boolean {
  const status = err.status || err.response?.status
  return [429, 500, 502, 503, 504, 529].includes(status)
}

export async function POST(req: NextRequest) {
  const body        = await req.json()
  const client_id   = String(body.client_id || '').trim().slice(0, 36)
  const item_id     = String(body.item_id || '').trim().slice(0, 36)
  const direction   = String(body.direction || '').trim().slice(0, 1000)
  const pillar      = String(body.pillar || '').trim().slice(0, 100)
  const slide_count = Math.min(Math.max(parseInt(body.slide_count) || 5, 3), 10)
  const platform    = String(body.platform || 'instagram').trim() as Platform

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
  const systemPrompt = buildCarouselSystemPrompt(brand, slide_count, direction || undefined, pillar || undefined, platform)
  const userPrompt = `Create a ${slide_count}-slide carousel for ${platform}. Return only the JSON object.`

  let aiResponse: any
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        aiResponse = await anthropic.messages.create({
          model: 'claude-sonnet-4-6',
          max_tokens: 3000,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        })
        break
      } catch (err: any) {
        if (!isTransientError(err) || attempt === 2) {
          throw err
        }
        const delay = Math.pow(2, attempt) * 1000
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  } catch (err: any) {
    const status = err.status || err.response?.status || 500
    const message = err.error?.message || err.message || 'API call failed'
    return NextResponse.json({ error: `Carousel AI generation failed: ${message}` }, { status })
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
        const falResult: any = await fal.run('fal-ai/flux-pro' as any, {
          input: {
            prompt: imagePrompt,
            negative_prompt: negativePrompt,
            image_size: imageSize,
            num_images: 1,
            num_inference_steps: 25,
            guidance_scale: 3.5,
            enable_safety_checker: true,
          },
        })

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
  const imageCost = completedSlides.filter((s: any) => s.image_url).length * 0.025
  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type: 'carousel',
      model: 'claude-sonnet-4-6 + flux-dev',
      cost_eur: textCost + imageCost,
      status: 'completed', triggered_by: 'operator',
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
  })
}
