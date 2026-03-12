// src/app/api/content/generate-carousel
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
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

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const item_id      = String(body.item_id || '').trim().slice(0, 36)
  const direction    = String(body.direction || '').trim().slice(0, 500)
  const pillar       = String(body.pillar || '').trim().slice(0, 100)
  const slide_count  = Math.min(Math.max(parseInt(body.slide_count) || 5, 3), 10)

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

  const voice = brand.voice_adjectives?.join(', ') || 'professional, friendly'

  // Step 1 — Generate carousel structure via Claude
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const systemPrompt = `You are a professional social media carousel designer.

BRAND: ${brand.tagline || 'No tagline'}
TARGET AUDIENCE: ${brand.target_audience || 'General audience'}
BRAND VOICE: ${voice}
VISUAL STYLE: ${brand.visual_style || 'Not specified'}
PRIMARY COLOR: ${brand.primary_color || '#000000'}
SECONDARY COLOR: ${brand.secondary_color || '#ffffff'}

Design a ${slide_count}-slide carousel. Each slide should flow naturally into the next.
Slide 1 is always the hook — make it stop the scroll.
Last slide always has a CTA.

RESPONSE FORMAT — respond ONLY with valid JSON, no markdown:
{
  "title": "carousel topic/title",
  "caption": "social media caption for the carousel post",
  "hashtags": ["hashtag1", "hashtag2"],
  "slides": [
    {
      "order": 1,
      "headline": "short punchy text shown on slide",
      "body": "supporting text on slide (1-2 sentences max) or null",
      "image_prompt": "detailed visual generation prompt for this slide's background image",
      "cta": null
    }
  ]
}`

  const userPrompt = `Create a ${slide_count}-slide carousel.${pillar ? ` Pillar: ${pillar}.` : ''}${direction ? ` Direction: ${direction}.` : ''} Return only the JSON.`

  let parsed: any
  let inputTokens = 0
  let outputTokens = 0

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })
    const rawText = response.content[0].type === 'text' ? response.content[0].text : ''
    inputTokens = response.usage.input_tokens
    outputTokens = response.usage.output_tokens
    const clean = rawText.replace(/```json|```/g, '').trim()
    parsed = JSON.parse(clean)
  } catch (err: any) {
    return NextResponse.json({ error: `Carousel structure generation failed: ${err.message}` }, { status: 500 })
  }

  // Step 2 — Generate images for each slide in parallel
  const slides = parsed.slides || []
  const slideResults = await Promise.allSettled(
    slides.map(async (slide: any) => {
      const enrichedPrompt = [
        slide.image_prompt,
        brand.visual_style ? `Style: ${brand.visual_style}` : '',
        'Square format, clean composition, social media carousel slide',
      ].filter(Boolean).join('. ')

      try {
        const result: any = await fal.run('fal-ai/flux/schnell', {
          input: {
            prompt: enrichedPrompt,
            image_size: 'square_hd',
            num_images: 1,
            enable_safety_checker: true,
          },
        })

        const imageUrl = result?.images?.[0]?.url
        if (!imageUrl) throw new Error('No image returned')

        // Store in Supabase Storage
        const imageRes = await fetch(imageUrl)
        const buffer = Buffer.from(await imageRes.arrayBuffer())
        const filename = `${client_id}/${item_id}-slide-${slide.order}.jpg`

        await supabase.storage
          .from('content-images')
          .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })

        const { data: pub } = supabase.storage
          .from('content-images')
          .getPublicUrl(filename)

        return { ...slide, image_url: pub.publicUrl }
      } catch {
        return { ...slide, image_url: null }
      }
    })
  )

  const completedSlides = slideResults.map((r, i) =>
    r.status === 'fulfilled' ? r.value : { ...slides[i], image_url: null }
  )

  // Update content_item caption + hashtags
  await supabase
    .from('content_items')
    .update({
      caption: parsed.caption?.trim().slice(0, 2200) || null,
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_url: completedSlides[0]?.image_url || null, // Cover slide
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Log job
  const cost = (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000 + completedSlides.length * 0.003
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'carousel',
    model: 'claude-sonnet-4-6 + flux-schnell',
    cost_eur: cost,
    status: 'completed',
    triggered_by: 'operator',
  })

  return NextResponse.json({
    title: parsed.title,
    caption: parsed.caption,
    hashtags: parsed.hashtags,
    slides: completedSlides,
    total_slides: completedSlides.length,
  })
}