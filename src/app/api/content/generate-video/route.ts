// src/app/api/content/generate-video/route.ts
//
// Image-to-video generation using Luma Dream Machine via fal.ai async queue.
//
// Luma generates a 5-second cinematic clip from the content item's brand image.
// This preserves the brand aesthetic (already generated with Flux + full brand DNA)
// and animates it with natural motion — ideal for Reels and TikTok.
//
// Why Luma: faster than Kling (~60-90s vs 2-5 min), strong cinematic quality,
// and the prompt controls motion direction well for social content.
//
// Flow:
//   1. Fetch content_item → get image_url + direction for motion prompt
//   2. Submit to fal.ai queue → returns request_id immediately (~1s)
//   3. Store request_id in assembly_manifest
//   4. Client polls /api/content/generate-video/status to check progress
//   5. When done, video_url is stored on the content_item
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'

fal.config({ credentials: process.env.FAL_API_KEY! })

const LUMA_MODEL = 'fal-ai/luma-dream-machine/image-to-video'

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

// Build a motion prompt from brand context + item direction
function buildMotionPrompt(direction: string, visualStyle: string): string {
  const base = direction
    ? `Bring this scene to life: ${direction.slice(0, 200)}.`
    : 'Animate this scene with subtle natural movement.'

  const style = visualStyle
    ? ` Visual style: ${visualStyle}.`
    : ''

  return `${base}${style} Slow cinematic camera movement, warm natural light, authentic atmosphere. No text overlays. Social media quality.`
}

export async function POST(req: NextRequest) {
  const body          = await req.json()
  const client_id     = String(body.client_id     || '').trim().slice(0, 36)
  const item_id       = String(body.item_id       || '').trim().slice(0, 36)
  const motion_prompt = String(body.motion_prompt || '').trim().slice(0, 500)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch the content item — we need its image_url and direction
  const { data: item } = await supabase
    .from('content_items')
    .select('image_url, direction, platform')
    .eq('id', item_id)
    .single()

  if (!item?.image_url) {
    return NextResponse.json(
      { error: 'Content item has no image. Generate an image first before creating video.' },
      { status: 400 }
    )
  }

  // Fetch brand for visual style context
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('visual_style')
    .eq('client_id', client_id)
    .single()

  const prompt = motion_prompt || buildMotionPrompt(
    item.direction || '',
    brand?.visual_style || ''
  )

  const aspectRatio = item.platform === 'linkedin' ? '16:9' : '9:16'

  let request_id: string
  try {
    const result = await fal.queue.submit(LUMA_MODEL as any, {
      input: {
        prompt,
        image_url:    item.image_url,
        duration:     '5s',
        aspect_ratio: aspectRatio,
      },
    }) as { request_id: string }
    request_id = result.request_id
  } catch (err: any) {
    return NextResponse.json({ error: `Video queue submission failed: ${err.message}` }, { status: 500 })
  }

  // Store queue state — status endpoint reads this to poll progress
  await supabase
    .from('content_items')
    .update({
      assembly_manifest: {
        request_id,
        model: LUMA_MODEL,
        prompt,
        source_image_url: item.image_url,
        aspect_ratio:     aspectRatio,
        submitted_at:     new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      item_id,
      job_type:     'video_generation',
      model:        LUMA_MODEL,
      cost_eur:     0.12,
      status:       'processing',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    success:    true,
    request_id,
    model:      LUMA_MODEL,
    message:    'Video queued. Poll /api/content/generate-video/status to check progress (ready in ~60-90s).',
  })
}
