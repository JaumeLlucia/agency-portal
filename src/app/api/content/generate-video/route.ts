// src/app/api/content/generate-video/route.ts
//
// Architecture: async queue pattern to avoid Vercel 60s timeout.
// Instead of waiting for Kling to render (2-5 min per clip), we:
//   1. Submit each shot to fal.ai queue → get request_id back in ~1s
//   2. Return all request_ids to the client immediately
//   3. Client polls /api/content/generate-video/status to check completion
//   4. When all clips ready, client proceeds to assemble step
//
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
  const body         = await req.json()
  const client_id    = String(body.client_id    || '').trim().slice(0, 36)
  const item_id      = String(body.item_id      || '').trim().slice(0, 36)
  const shots        = Array.isArray(body.shots) ? body.shots.slice(0, 10) : []
  const quality      = body.quality === 'pro' ? 'pro' : 'fast'

  if (!client_id || !item_id || shots.length === 0) {
    return NextResponse.json({ error: 'client_id, item_id, and shots are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('visual_style')
    .eq('client_id', client_id)
    .single()

  const model = quality === 'pro'
    ? 'fal-ai/kling-video/v1.6/pro/text-to-video'
    : 'fal-ai/kling-video/v1.6/standard/text-to-video'

  // Submit all shots to fal.ai queue in parallel — returns immediately
  const submittedShots = await Promise.allSettled(
    shots.map(async (shot: any) => {
      const prompt = [
        shot.visual_prompt,
        brand?.visual_style ? `Style: ${brand.visual_style}` : '',
        'Cinematic, high quality, warm natural light, social media ready',
      ].filter(Boolean).join('. ')

      const { request_id } = await fal.queue.submit(model, {
        input: {
          prompt,
          duration:     Math.min(shot.duration_seconds || 5, 10),
          aspect_ratio: '9:16',
        },
      }) as { request_id: string }

      return {
        order:      shot.order,
        request_id,
        model,
        duration:   shot.duration_seconds || 5,
        prompt,
      }
    })
  )

  const queued = submittedShots
    .filter(r => r.status === 'fulfilled')
    .map(r => (r as PromiseFulfilledResult<any>).value)

  const failed = submittedShots
    .filter(r => r.status === 'rejected')
    .map((r, i) => ({ order: shots[i]?.order, error: (r as PromiseRejectedResult).reason?.message }))

  if (queued.length === 0) {
    return NextResponse.json({ error: 'All shots failed to queue' }, { status: 500 })
  }

  // Store queue state in DB so the status endpoint can check it
  await supabase
    .from('content_items')
    .update({
      assembly_manifest: {
        clip_queue:    queued,
        model,
        quality,
        submitted_at:  new Date().toISOString(),
        total_shots:   shots.length,
        queued_shots:  queued.length,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type:     'video_generation',
      model,
      cost_eur:     queued.length * (quality === 'pro' ? 0.25 : 0.10),
      status:       'processing',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    queued:      queued.length,
    failed:      failed.length,
    total_shots: shots.length,
    // Return request_ids so client can poll
    clip_queue:  queued.map(q => ({
      order:      q.order,
      request_id: q.request_id,
      model:      q.model,
      duration:   q.duration,
    })),
    message: `${queued.length} clips queued. Poll /api/content/generate-video/status to check progress.`,
  })
}