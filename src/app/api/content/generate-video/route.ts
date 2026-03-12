// src/app/api/content/generate/video
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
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
  const shots        = Array.isArray(body.shots) ? body.shots.slice(0, 10) : []
  const voiceover_url = String(body.voiceover_url || '').trim().slice(0, 500)
  const quality      = body.quality === 'pro' ? 'pro' : 'fast'

  if (!client_id || !item_id || shots.length === 0) {
    return NextResponse.json({ error: 'client_id, item_id, and shots are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch brand visual style
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('visual_style')
    .eq('client_id', client_id)
    .single()

  // Generate each shot as a video clip
  const model = quality === 'pro'
    ? 'fal-ai/kling-video/v1.6/pro/text-to-video'
    : 'fal-ai/kling-video/v1.6/standard/text-to-video'

  const videoClips: { order: number; url: string; duration: number }[] = []

  for (const shot of shots) {
    const prompt = [
      shot.visual_prompt,
      brand?.visual_style ? `Style: ${brand.visual_style}` : '',
      'Cinematic, high quality, social media ready',
    ].filter(Boolean).join('. ')

    try {
      const result: any = await fal.run(model, {
        input: {
          prompt,
          duration: Math.min(shot.duration_seconds || 5, 10),
          aspect_ratio: '9:16',
        },
      })

      const videoUrl = result?.video?.url
      if (videoUrl) {
        // Download and store in Supabase
        const videoRes = await fetch(videoUrl)
        const buffer = Buffer.from(await videoRes.arrayBuffer())
        const filename = `${client_id}/${item_id}-shot-${shot.order}.mp4`

        await supabase.storage
          .from('content-videos')
          .upload(filename, buffer, { contentType: 'video/mp4', upsert: true })

        const { data: pub } = supabase.storage
          .from('content-videos')
          .getPublicUrl(filename)

        videoClips.push({
          order: shot.order,
          url: pub.publicUrl,
          duration: shot.duration_seconds || 5,
        })
      }
    } catch (err: any) {
      console.error(`Shot ${shot.order} failed:`, err.message)
      // Continue with remaining shots
    }
  }

  if (videoClips.length === 0) {
    return NextResponse.json({ error: 'All shots failed to generate' }, { status: 500 })
  }

  // Store video clips reference in content_item
  await supabase
    .from('content_items')
    .update({
      video_url: videoClips[0].url, // First clip as preview
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Log job
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'video_generation',
    model,
    cost_eur: videoClips.length * (quality === 'pro' ? 0.25 : 0.10),
    status: 'completed',
    triggered_by: 'operator',
  })

  return NextResponse.json({
    clips: videoClips,
    voiceover_url,
    total_clips: videoClips.length,
  })
}