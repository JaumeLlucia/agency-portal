import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import * as fal from '@fal-ai/serverless-client'
import { buildBrandedImagePrompt } from '@/lib/brand-prompt'

fal.config({ credentials: process.env.FAL_API_KEY! })

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: {name: string; value: string; options: Record<string, unknown>}[]) => cs.forEach(({ name, value, options }) =>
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
  tiktok_video: 'portrait_16_9',
  linkedin_post: 'landscape_4_3',
  facebook_post: 'landscape_4_3',
  default: 'square_hd',
}

export async function POST(req: NextRequest) {
  const body = await req.json()

  const item_id = String(body.item_id || '').trim().slice(0, 36) || null
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const prompt = String(body.prompt || '').trim().slice(0, 1000)
  const platform = String(body.platform || '').trim().slice(0, 20)
  const content_type = String(body.content_type || 'post').trim().slice(0, 20)
  const quality = body.quality === 'pro' ? 'pro' : 'schnell'

  if (!client_id || !prompt) {
    return NextResponse.json({ error: 'client_id and prompt are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch full brand profile to enrich the image prompt
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  // Build a deeply brand-aware image prompt
  // This is the key upgrade: instead of appending 2 generic words,
  // we layer the full visual identity onto the base prompt
  const enrichedPrompt = brand
    ? buildBrandedImagePrompt(prompt, brand, platform, content_type)
    : `${prompt}, professional photography, high quality, social media ready`

  const ratioKey = `${platform}_${content_type}`
  const imageSize = ASPECT_RATIOS[ratioKey] || ASPECT_RATIOS.default
  const model = quality === 'pro' ? 'fal-ai/flux-pro' : 'fal-ai/flux/schnell'

  let falResult: any
  try {
    falResult = await fal.run(model, {
      input: {
        prompt: enrichedPrompt,
        image_size: imageSize,
        num_images: 1,
        enable_safety_checker: true,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: `Image generation failed: ${err.message}` }, { status: 500 })
  }

  const imageUrl = falResult?.images?.[0]?.url
  if (!imageUrl) {
    return NextResponse.json({ error: 'No image returned from fal.ai' }, { status: 500 })
  }

  // Download and store in Supabase Storage (fal.ai URLs expire)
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
    // Fall back to fal.ai URL if storage fails
    storedUrl = imageUrl
  }

  // Update content_item if item_id provided
  if (item_id) {
    await supabase
      .from('content_items')
      .update({
        image_url: storedUrl,
        image_model: model,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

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
    prompt_used: enrichedPrompt, // Return so operator can see what was sent to fal.ai
  })
}