import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildBrandedImagePrompt, buildCarouselSlidePrompt, buildNegativePrompt } from '@/lib/brand-prompt'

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

const ASPECT_RATIOS: Record<string, string> = {
  instagram_post: 'square_hd',
  instagram_story: 'portrait_4_3',
  instagram_reel: 'portrait_16_9',
  instagram_carousel: 'square_hd',
  tiktok_post: 'portrait_16_9',
  tiktok_carousel: 'portrait_16_9',
  tiktok_video: 'portrait_16_9',
  linkedin_post: 'landscape_4_3',
  facebook_post: 'landscape_4_3',
  default: 'square_hd',
}

// Flux Pro supports negative prompts — Schnell does not as reliably
// We send them regardless and let fal.ai handle it
const FAL_MODELS = {
  pro: 'fal-ai/flux-pro',
  schnell: 'fal-ai/flux/schnell',
}

export async function POST(req: NextRequest) {
  const body = await req.json()

  const item_id = String(body.item_id || '').trim().slice(0, 36) || null
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const prompt = String(body.prompt || '').trim().slice(0, 1500)
  const platform = String(body.platform || '').trim().slice(0, 20)
  const content_type = String(body.content_type || 'post').trim().slice(0, 20)
  const quality = body.quality === 'pro' ? 'pro' : 'schnell'
  const series_anchor = String(body.series_anchor || '').trim()
  const slide_number = parseInt(body.slide_number) || 1
  // slide_index: 0-based, used to update metadata.slides[n].image_url for carousels
  const slide_index = body.slide_index !== undefined ? parseInt(body.slide_index) : null

  if (!client_id || !prompt) {
    return NextResponse.json({ error: 'client_id and prompt are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch full brand profile
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  // Build fully brand-aware image prompt
  // For carousel slides: use buildCarouselSlidePrompt to anchor to the shared visual world
  const enrichedPrompt = brand
    ? (series_anchor
        ? buildCarouselSlidePrompt(prompt, series_anchor, brand, slide_number, 5)
        : buildBrandedImagePrompt(prompt, brand, platform, content_type))
    : `${prompt}, professional photography, authentic, high quality`

  // Build negative prompt — kills the stock photo / generic AI look
  const negativePrompt = brand
    ? buildNegativePrompt(brand)
    : 'stock photo, generic, watermark, text, artificial lighting, overprocessed'

  const ratioKey = `${platform}_${content_type}`
  const imageSize = ASPECT_RATIOS[ratioKey] || ASPECT_RATIOS.default
  const model = FAL_MODELS[quality]

  let falResult: any
  try {
    falResult = await fal.run(model as any, {
      input: {
        prompt: enrichedPrompt,
        negative_prompt: negativePrompt,
        image_size: imageSize,
        num_images: 1,
        enable_safety_checker: true,
        // Higher quality settings for Pro
        ...(quality === 'pro' ? {
          guidance_scale: 3.5,
          num_inference_steps: 28,
        } : {
          num_inference_steps: 4,
        }),
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: `Image generation failed: ${err.message}` }, { status: 500 })
  }

  const imageUrl = falResult?.data?.images?.[0]?.url ?? falResult?.images?.[0]?.url
  if (!imageUrl) {
    return NextResponse.json({ error: 'No image returned from fal.ai' }, { status: 500 })
  }

  // Download and store in Supabase Storage
  let storedUrl = imageUrl
  try {
    const imageRes = await fetch(imageUrl)
    const buffer = Buffer.from(await imageRes.arrayBuffer())
    const filename = `${client_id}/${item_id || 'temp'}-${Date.now()}.jpg`

    const { error: uploadError } = await supabase.storage
      .from('content-images')
      .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })

    if (!uploadError) {
      const { data: publicUrl } = supabase.storage
        .from('content-images')
        .getPublicUrl(filename)
      storedUrl = publicUrl.publicUrl
    }
  } catch {
    storedUrl = imageUrl
  }

  if (item_id) {
    if (slide_index !== null && slide_index >= 0) {
      // Carousel: update the specific slide's image_url inside metadata.slides[n]
      // Fetch current metadata first, then patch the relevant slide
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
          // slide 0 is the cover image
          ...(slide_index === 0 ? { image_url: storedUrl } : {}),
          metadata: meta,
          image_model: model,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item_id)
    } else {
    await supabase
      .from('content_items')
      .update({
        image_url: storedUrl,
        image_model: model,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)
    }

    try {
      await supabase.from('generation_jobs').insert({
        client_id,
        item_id,
        job_type: 'image_generation',
        model,
        cost_eur: quality === 'pro' ? 0.05 : 0.003,
        status: 'completed',
        triggered_by: 'operator',
      })
    } catch { /* non-critical */ }
  }

  return NextResponse.json({
    image_url: storedUrl,
    // Return prompts so operator can inspect exactly what was sent
    prompt_used: enrichedPrompt,
    negative_prompt_used: negativePrompt,
  })
}