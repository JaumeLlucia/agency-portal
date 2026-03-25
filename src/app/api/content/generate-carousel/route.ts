// src/app/api/content/generate-carousel/route.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import * as fal from '@fal-ai/serverless-client'
import {
  buildCarouselSystemPrompt,
  buildBrandedImagePrompt,
  buildNegativePrompt,
} from '@/lib/brand-prompt'
import { estimateCost } from '@/lib/brand-context'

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

export async function POST(req: NextRequest) {
  const body       = await req.json()
  const client_id  = String(body.client_id || '').trim().slice(0, 36)
  const item_id    = String(body.item_id || '').trim().slice(0, 36)
  const direction  = String(body.direction || '').trim().slice(0, 500)
  const pillar     = String(body.pillar || '').trim().slice(0, 100)
  const slide_count = Math.min(Math.max(parseInt(body.slide_count) || 5, 3), 10)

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

  // Step 1 — Generate carousel structure via Claude (always Sonnet for carousels)
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const systemPrompt = buildCarouselSystemPrompt(brand, slide_count, direction || undefined, pillar || undefined)
  const userPrompt = `Create a ${slide_count}-slide carousel. Return only the JSON object.`

  const aiResponse = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 3000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  })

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

  // Step 2 — Enrich image prompts with full brand visual identity, then generate images in parallel
  const negativePrompt = buildNegativePrompt(brand)
  const enrichedSlides = parsed.slides.map((slide: any) => ({
    ...slide,
    image_prompt: slide.image_prompt
      ? buildBrandedImagePrompt(slide.image_prompt, brand, 'instagram', 'carousel')
      : null,
  }))

  const imageResults = await Promise.allSettled(
    enrichedSlides.map(async (slide: any, i: number) => {
      if (!slide.image_prompt) return { ...slide, image_url: null }

      try {
        const falResult: any = await fal.run('fal-ai/flux/schnell', {
          input: {
            prompt: slide.image_prompt,
            negative_prompt: negativePrompt,
            image_size: 'square_hd',
            num_images: 1,
            num_inference_steps: 8,
            enable_safety_checker: true,
          },
        })

        const imageUrl = falResult?.images?.[0]?.url
        if (!imageUrl) return { ...slide, image_url: null }

        // Store in Supabase Storage (fal.ai URLs expire)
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
    r.status === 'fulfilled' ? r.value : { ...enrichedSlides[i], image_url: null }
  )

  // Update content_item
  await supabase
    .from('content_items')
    .update({
      caption:    parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:   Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_url:  completedSlides[0]?.image_url || null,
      status:     'in_review',
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Log job
  const textCost = estimateCost('claude', inputTokens, outputTokens)
  const imageCost = completedSlides.filter((s: any) => s.image_url).length * 0.003
  try {
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'carousel',
    model: 'claude-sonnet-4-6 + flux-schnell',
    cost_eur: textCost + imageCost,
    status: 'completed', triggered_by: 'operator',
  })
} catch { /* non-critical */ }

  return NextResponse.json({
    title:        parsed.title,
    caption:      parsed.caption,
    hashtags:     parsed.hashtags,
    slides:       completedSlides,
    total_slides: completedSlides.length,
  })
}