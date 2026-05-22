// POST /api/content/generate-video/regenerate-shot
//
// Resubmits a SINGLE shot to fal.ai without touching the other clips.
// Used by the per-clip regenerate button in the reel review UI.
//
// Body: { item_id, shot_order, client_id, updated_visual_prompt?, reference_image_urls?, tier?, video_purpose? }
// Response: { success, request_id, model_used, shot_order }

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { buildReelShotPrompt, buildVideoShotHint } from '@/lib/brand-prompt'
import {
  videoModelChain,
  estimateVideoCost,
  type RouteTier,
  type VideoPurpose,
  type ReferenceMode,
} from '@/lib/model-router'
import { buildVideoInput, type VideoInputExtras } from '@/lib/video-input'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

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
  const item_id    = String(body.item_id    || '').trim().slice(0, 36)
  const client_id  = String(body.client_id  || '').trim().slice(0, 36)
  const shot_order = parseInt(body.shot_order) || 1

  if (!item_id || !client_id) {
    return NextResponse.json({ error: 'item_id and client_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch the content item to get existing manifest + metadata
  const { data: item } = await supabase
    .from('content_items')
    .select('assembly_manifest, metadata, generation_tier, platform')
    .eq('id', item_id)
    .single()

  if (!item) return NextResponse.json({ error: 'Content item not found' }, { status: 404 })

  const parseJson = (raw: any) => {
    if (!raw) return {}
    if (typeof raw === 'string') { try { return JSON.parse(raw) } catch { return {} } }
    return raw
  }

  const manifest = parseJson(item.assembly_manifest)
  const meta = parseJson(item.metadata)

  // Resolve the specific shot from metadata.shots
  const shots: any[] = Array.isArray(meta.shots) ? meta.shots : []
  const shot = shots.find((s: any) => s.order === shot_order)
  if (!shot) {
    return NextResponse.json({ error: `Shot ${shot_order} not found in metadata` }, { status: 400 })
  }

  const tier = (['production', 'test'].includes(body.tier || item.generation_tier)
    ? (body.tier || item.generation_tier)
    : 'production') as RouteTier

  const rawPurpose = body.video_purpose || manifest.video_purpose || 'broll'
  const video_purpose = (
    ['broll', 'spokesperson', 'product_motion', 'artistic'].includes(rawPurpose) ? rawPurpose : 'broll'
  ) as VideoPurpose

  const aspectRatio = String(item.platform || 'instagram').includes('linkedin') ? '16:9' : '9:16'

  // Fetch brand profile
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  // Resolve reference images — body override → existing shot metadata
  const refUrls: string[] = Array.isArray(body.reference_image_urls)
    ? body.reference_image_urls
    : (Array.isArray(shot.reference_image_urls) ? shot.reference_image_urls : [])

  const hasRef = refUrls.length > 0
  let referenceMode: ReferenceMode | undefined
  let imageUrlForShot: string | undefined
  let referenceImageUrlsForShot: string[] | undefined

  if (refUrls.length > 1) {
    referenceMode = 'style-ref'
    referenceImageUrlsForShot = refUrls
  } else if (refUrls.length === 1) {
    referenceMode = 'first-frame'
    imageUrlForShot = refUrls[0]
  }

  const shotChain = videoModelChain({
    tier, video_purpose,
    has_brand_images: false,
    has_image_source: false,
    has_reference: hasRef,
    reference_mode: referenceMode,
  })

  const primaryModel = shotChain[0]
  const modelFamily: 'veo' | 'kling' | 'seedance' | 'other' =
    primaryModel.startsWith('fal-ai/veo3')       ? 'veo' :
    primaryModel.includes('kling-video')          ? 'kling' :
    primaryModel.startsWith('bytedance/seedance') ? 'seedance' : 'other'

  // Use updated visual prompt if provided, else fall back to existing
  const visualPrompt = String(body.updated_visual_prompt || shot.visual_prompt || '').trim()
  const continuityAnchor = meta.visual_continuity_anchor || ''

  const fullPrompt = continuityAnchor
    ? buildReelShotPrompt(visualPrompt, continuityAnchor, brand ?? {}, shot_order, shots.length, undefined, modelFamily)
    : (() => {
        const hint = brand ? buildVideoShotHint(brand) : ''
        return hint ? `${visualPrompt}. ${hint}` : visualPrompt
      })()

  const extras: VideoInputExtras = {
    imageUrl: imageUrlForShot,
    referenceImageUrls: referenceImageUrlsForShot,
    generateAudio: video_purpose === 'spokesperson',
  }

  // Submit to fal.ai
  let request_id: string
  let model_used: string = primaryModel
  let lastErr: unknown

  for (let i = 0; i < shotChain.length; i++) {
    const m = shotChain[i]
    const input = buildVideoInput(m, fullPrompt, aspectRatio, shot.duration_seconds || 5, extras)
    try {
      const result = await fal.queue.submit(m as any, { input }) as { request_id: string }
      if (result?.request_id) {
        request_id = result.request_id
        model_used = m
        break
      }
    } catch (err: any) {
      lastErr = err
      const status = err?.status ?? err?.statusCode ?? 0
      const msg = String(err?.message || err)
      const isContentRejection = status === 422 || msg.includes('Could not generate') || msg.includes('invalid_request')
      if (isContentRejection && i < shotChain.length - 1) continue
      return NextResponse.json({ error: `Submit failed: ${err.message}` }, { status: 500 })
    }
  }

  if (!request_id!) {
    const msg = lastErr instanceof Error ? (lastErr as Error).message : String(lastErr)
    return NextResponse.json({ error: `All models rejected shot ${shot_order}: ${msg}` }, { status: 500 })
  }

  // Update only this shot's entry in clip_queue within the manifest
  const clip_queue: any[] = Array.isArray(manifest.clip_queue) ? manifest.clip_queue : []
  const updatedQueue = clip_queue.map((c: any) =>
    c.order === shot_order
      ? { ...c, request_id: request_id!, model: model_used, status: 'resubmitted', resubmitted_at: new Date().toISOString() }
      : c
  )
  if (!updatedQueue.find((c: any) => c.order === shot_order)) {
    updatedQueue.push({
      request_id: request_id!, order: shot_order,
      model: model_used, duration_seconds: shot.duration_seconds,
      tier, prompt: fullPrompt.slice(0, 600), aspect_ratio: aspectRatio,
      fallback_chain: shotChain.slice(1),
    })
  }

  await supabase
    .from('content_items')
    .update({
      assembly_manifest: { ...manifest, clip_queue: updatedQueue },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type: `video_clip_regen_shot_${shot_order}`,
      model: model_used, provider: 'fal', tier,
      cost_eur: estimateVideoCost(model_used, shot.duration_seconds || 5),
      status: 'processing',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    success: true,
    request_id: request_id!,
    model_used,
    shot_order,
    message: `Shot ${shot_order} requeued with ${model_used}. Poll /api/content/generate-video/status.`,
  })
}
