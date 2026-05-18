// src/app/api/content/generate-video/route.ts
//
// Provider-aware, archetype-routed video clip generation.
//
// Routing is demand-based — exactly as image generation routes via model-router.ts.
// The operator sets (or overrides) the archetype in the review UI; the route calls
// routeReelGeneration() to select the best model+provider pair for that archetype
// and quality tier.
//
// Five archetypes:
//   A — Talking head / lip-sync   → Hedra Character 3 (PRO) / HappyHorse (TEST)
//   B — Product showcase          → Seedance 2.0 ref (PRO) / Kling 2.6 i2v (TEST)
//   C — Lifestyle + voiceover     → Veo 3.1 Fast (PRO) / Wan 2.7 (TEST)  [default]
//   D — Explainer / motion        → Runway Gen-4 Turbo (PRO) / Pika 2.2 (TEST)
//   E — Quick-cut social ad       → Seedance Fast (PRO) / Hailuo 02 (TEST)
//
// All submissions return a { request_id, provider, model } stored in assembly_manifest.
// Status polling at /api/content/generate-video/status routes to the correct provider.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import {
  routeReelGeneration,
  inferReelArchetype,
  estimateVideoCost,
  type ReelArchetype,
  type QualityTier,
} from '@/lib/model-router'
import { submitVideoJob, getConfiguredProviders } from '@/lib/video-providers'
import { buildBrandedVideoPrompt, getBrandImageUrls } from '@/lib/brand-prompt'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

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

const VALID_ARCHETYPES: ReelArchetype[] = ['A', 'B', 'C', 'D', 'E']

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id   || '').trim().slice(0, 36)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const quality_tier: QualityTier = body.quality_tier === 'test' ? 'test' : 'pro'
  const supabase = await getSupabase()

  // Load content item for shots, direction, platform, metadata
  const { data: item } = await supabase
    .from('content_items')
    .select('metadata, direction, platform, image_url, quality_tier, video_archetype')
    .eq('id', item_id)
    .single()

  if (!item) return NextResponse.json({ error: 'Content item not found' }, { status: 404 })

  const meta          = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
  const shots: any[]  = Array.isArray(meta.shots) ? meta.shots : []
  const platform      = String(item.platform || body.platform || 'instagram')
  const direction     = String(item.direction || body.direction || '')
  const language      = String(body.language || meta.language || 'es')

  // Resolve archetype: explicit body param > stored on item > inferred from direction
  const rawArchetype = body.archetype || item.video_archetype || meta.video_archetype
  const archetype: ReelArchetype = VALID_ARCHETYPES.includes(rawArchetype)
    ? rawArchetype
    : inferReelArchetype({
        needs_spokesperson: body.needs_spokesperson || false,
        has_product_image:  Boolean(item.image_url),
        direction,
      })

  // Load brand profile for visual enrichment + provider config
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  const { data: clientRow } = await supabase
    .from('clients')
    .select('tier')
    .eq('id', client_id)
    .single()

  const brandImageUrls = brand ? getBrandImageUrls(brand) : []
  const configured     = getConfiguredProviders()

  // Route: demand-based model + provider selection
  const route = routeReelGeneration({
    archetype,
    quality_tier,
    language,
    has_brand_face:     Boolean(body.brand_face_url || (archetype === 'A' && brandImageUrls[0])),
    has_product_image:  Boolean(item.image_url),
    has_brand_images:   brandImageUrls.length > 0,
    client_tier:        clientRow?.tier || 'growth',
    hedra_key_set:      configured.hedra,
    runway_key_set:     configured.runway,
    higgsfield_key_set: configured.higgsfield,
  })

  // ── Multi-shot mode (shots[] from the script) ─────────────────────────────
  if (shots.length > 0) {
    const durationSeconds = parseInt(body.duration_seconds) || 5
    const aspectRatio     = platform === 'linkedin' ? '16:9' : '9:16'
    const negativePrompt  = 'blur, distort, low quality, watermark, text overlay, generic stock footage, corporate stock look'

    const submissions = await Promise.allSettled(
      shots.map(async (shot: any) => {
        const basePrompt     = shot.visual_prompt || ''
        const enrichedPrompt = brand ? buildBrandedVideoPrompt(basePrompt, brand) : basePrompt

        const jobResult = await submitVideoJob({
          prompt:            enrichedPrompt,
          model:             route.videoModel,
          provider:          route.videoProvider,
          mode:              route.videoMode,
          aspectRatio,
          durationSeconds,
          imageUrl:          item.image_url || brandImageUrls[0],
          referenceImageUrl: brandImageUrls[0],
          audioEnabled:      false,   // we supply voiceover separately
          negativePrompt,
        })

        return {
          request_id:       jobResult.requestId,
          provider:         jobResult.provider,
          model:            jobResult.model,
          order:            shot.order,
          duration_seconds: durationSeconds,
        }
      })
    )

    const clip_queue: any[] = []
    const errors: string[]  = []

    submissions.forEach((res, idx) => {
      const shot = shots[idx]
      if (res.status === 'fulfilled') {
        clip_queue.push(res.value)
      } else {
        const msg = res.status === 'rejected' ? (res.reason?.message || String(res.reason)) : 'unknown'
        errors.push(`Shot ${shot.order}: ${msg}`)
      }
    })

    if (clip_queue.length === 0) {
      return NextResponse.json({ error: `All clip submissions failed. ${errors.join(' · ')}` }, { status: 500 })
    }

    await supabase
      .from('content_items')
      .update({
        video_archetype:   archetype,
        quality_tier,
        assembly_manifest: {
          clip_queue,
          archetype,
          quality_tier,
          route_reason: route.routingReason,
          submitted_at: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    try {
      await supabase.from('generation_jobs').insert({
        client_id, item_id,
        job_type:     'video_clips',
        model:        route.videoModel,
        provider:     route.videoProvider,
        cost_eur:     clip_queue.length * route.estimatedClipCostEur,
        status:       'processing',
        triggered_by: body.triggered_by || 'operator',
        routing_reason: route.routingReason,
      })
    } catch { /* non-critical */ }

    return NextResponse.json({
      success:       true,
      clip_queue,
      archetype,
      model:         route.videoModel,
      provider:      route.videoProvider,
      quality_tier,
      routing_reason: route.routingReason,
      estimated_cost_eur: clip_queue.length * route.estimatedClipCostEur,
      errors:        errors.length > 0 ? errors : undefined,
      message:       `${clip_queue.length}/${shots.length} clips queued via ${route.videoProvider}. Poll /api/content/generate-video/status.`,
    })
  }

  // ── Single-clip mode (animates item's cover image) ────────────────────────
  const motion_prompt  = String(body.motion_prompt || body.prompt || direction || 'Animate with subtle natural movement.').trim().slice(0, 1000)
  const enrichedPrompt = brand ? buildBrandedVideoPrompt(motion_prompt, brand) : motion_prompt
  const aspectRatio    = platform === 'linkedin' ? '16:9' : '9:16'
  const durationSeconds = parseInt(body.duration_seconds) || 5

  let submitResult: Awaited<ReturnType<typeof submitVideoJob>>
  try {
    submitResult = await submitVideoJob({
      prompt:            enrichedPrompt,
      model:             route.videoModel,
      provider:          route.videoProvider,
      mode:              route.videoMode,
      aspectRatio,
      durationSeconds,
      imageUrl:          item.image_url || brandImageUrls[0],
      referenceImageUrl: brandImageUrls[0],
      audioEnabled:      false,
    })
  } catch (err: any) {
    return NextResponse.json({ error: `Video submission failed: ${err.message}` }, { status: 500 })
  }

  await supabase
    .from('content_items')
    .update({
      video_archetype:   archetype,
      quality_tier,
      assembly_manifest: {
        request_id:   submitResult.requestId,
        provider:     submitResult.provider,
        model:        submitResult.model,
        archetype,
        quality_tier,
        route_reason: route.routingReason,
        prompt:       enrichedPrompt,
        submitted_at: new Date().toISOString(),
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type:       'video_generation',
      model:          route.videoModel,
      provider:       route.videoProvider,
      cost_eur:       route.estimatedClipCostEur,
      status:         'processing',
      triggered_by:   body.triggered_by || 'operator',
      routing_reason: route.routingReason,
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    success:           true,
    request_id:        submitResult.requestId,
    provider:          submitResult.provider,
    model:             route.videoModel,
    archetype,
    quality_tier,
    routing_reason:    route.routingReason,
    estimated_cost_eur: route.estimatedClipCostEur,
    message:           `Video queued via ${route.videoProvider} (${route.videoModel}). Poll /api/content/generate-video/status.`,
  })
}
