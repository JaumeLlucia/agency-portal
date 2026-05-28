// src/app/api/content/generate-reel/route.ts
//
// Single entry point for the Seedance 2.0 reel pipeline.
// Replaces the old generate-script → generate-video → assemble-video chain.
//
// POST { client_id, item_id, revision_notes? }
//   1. Fetches brand_profile + brand_image_assets + content_item
//   2. Calls Reel Director (Claude Opus 4.7) → master_prompt + reference picks + caption
//   3. Persists caption/hashtags/metadata to content_items
//   4. Submits fal.queue for Seedance 2.0 Pro ref-to-video (async, 2-5 min)
//   5. Stores video_job_id, sets status='generating'
//   6. Returns immediately with { item_id, job_id, master_prompt }

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { runReelDirector } from '@/lib/reel-director'
import { SEEDANCE_REEL_MODEL, SEEDANCE_REEL_MAX_DURATION } from '@/lib/model-router'

export const runtime = 'nodejs'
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

// fal.queue.submit with 429 retry (up to 3 attempts, 5s delay).
async function submitToFal(
  prompt: string,
  imageUrls: string[],
  duration: number,
): Promise<string> {
  const input: Record<string, any> = {
    prompt,
    duration,
    aspect_ratio: '9:16',
  }
  if (imageUrls.length > 0) {
    input.image_urls = imageUrls
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const result = await fal.queue.submit(SEEDANCE_REEL_MODEL as any, { input }) as { request_id: string }
      return result.request_id
    } catch (err: any) {
      const is429 = err?.status === 429 || err?.statusCode === 429
        || String(err?.message || '').includes('429')
        || String(err?.message || '').includes('rate limit')
      if (is429 && attempt < 3) {
        await new Promise(r => setTimeout(r, 5000))
        continue
      }
      throw err
    }
  }
  throw new Error('fal.queue.submit: max retries exceeded')
}

export async function POST(req: NextRequest) {
  const body         = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const item_id      = String(body.item_id || '').trim().slice(0, 36)
  const revision_notes = String(body.revision_notes || '').trim().slice(0, 1000)

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // ── Fetch all context in parallel ────────────────────────────────────────────
  const [
    { data: brand },
    { data: contentItem },
    { data: brandAssetsRaw },
  ] = await Promise.all([
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_items').select('*').eq('id', item_id).single(),
    supabase
      .from('brand_image_assets')
      .select('id, url, tags, description, is_default')
      .eq('client_id', client_id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false }),
  ])

  if (!brand) {
    return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })
  }
  if (!contentItem) {
    return NextResponse.json({ error: 'Content item not found' }, { status: 404 })
  }

  const brandAssets = (brandAssetsRaw as any[]) ?? []

  // Prefer explicit revision_notes in the request body; fall back to DB value
  const effectiveRevisionNotes = revision_notes
    || (contentItem as any).revision_notes?.trim() || ''

  // ── Run Reel Director (Opus 4.7) ─────────────────────────────────────────────
  let directorOutput
  try {
    directorOutput = await runReelDirector({
      brand,
      item: {
        id:             item_id,
        client_id,
        platform:       contentItem.platform || 'instagram',
        pillar:         contentItem.pillar || undefined,
        direction:      contentItem.direction || undefined,
        title:          contentItem.title || undefined,
        revision_notes: effectiveRevisionNotes || undefined,
      },
      brandAssets,
      revisionNotes: effectiveRevisionNotes || undefined,
    })
  } catch (err: any) {
    console.error('[generate-reel] Reel Director failed:', err.message)
    await supabase
      .from('content_items')
      .update({ status: 'failed', revision_notes: `Reel Director failed: ${err.message?.slice(0, 400)}`, updated_at: new Date().toISOString() })
      .eq('id', item_id)
    return NextResponse.json({ error: `Reel Director failed: ${err.message}` }, { status: 500 })
  }

  const {
    master_prompt,
    reference_image_ids,
    reference_image_urls,
    caption,
    hashtags,
    voiceover_script,
    music_mood,
    duration_seconds,
    picker_reason,
  } = directorOutput

  // ── Submit Seedance 2.0 to fal queue (non-blocking) ──────────────────────────
  const duration = Math.min(duration_seconds || SEEDANCE_REEL_MAX_DURATION, SEEDANCE_REEL_MAX_DURATION)

  let job_id: string
  try {
    job_id = await submitToFal(master_prompt, reference_image_urls, duration)
  } catch (err: any) {
    console.error('[generate-reel] fal submit failed:', err.message)
    await supabase
      .from('content_items')
      .update({ status: 'failed', revision_notes: `Seedance submit failed: ${err.message?.slice(0, 400)}`, updated_at: new Date().toISOString() })
      .eq('id', item_id)
    return NextResponse.json({ error: `Seedance submit failed: ${err.message}` }, { status: 500 })
  }

  // ── Persist Reel Director output + job_id ────────────────────────────────────
  const existingMeta = typeof contentItem.metadata === 'object' && contentItem.metadata !== null
    ? contentItem.metadata
    : {}
  const existingHistory: any[] = Array.isArray((existingMeta as any).reel_director_history)
    ? (existingMeta as any).reel_director_history
    : []

  const updatedMeta = {
    ...existingMeta,
    reel_director: {
      master_prompt,
      reference_image_ids,
      voiceover_script,
      music_mood,
      duration_seconds: duration,
      picker_reason,
      generated_at: new Date().toISOString(),
    },
    reel_director_history: [
      ...existingHistory,
      { master_prompt, generated_at: new Date().toISOString() },
    ].slice(-5), // keep last 5 versions
  }

  await supabase
    .from('content_items')
    .update({
      caption:      caption?.slice(0, 2200) || null,
      hashtags:     hashtags?.slice(0, 30) || [],
      metadata:     updatedMeta,
      video_job_id: job_id,
      status:       'generating',
      updated_at:   new Date().toISOString(),
    })
    .eq('id', item_id)

  // ── Log generation job ────────────────────────────────────────────────────────
  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      item_id,
      job_type:             'reel',
      model:                'claude-opus-4-7',
      image_model:          SEEDANCE_REEL_MODEL,
      routing_reason:       `seedance-2.0 ref-to-video | refs=${reference_image_ids.length} | ${picker_reason?.slice(0, 200)}`,
      reference_image_ids:  reference_image_ids.length > 0 ? reference_image_ids : null,
      image_picker_reason:  picker_reason || null,
      cost_eur:             duration * 0.08, // ~$0.08/s placeholder, update when Seedance pricing is confirmed
      status:               'pending',
      triggered_by:         body.triggered_by || 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    item_id,
    job_id,
    master_prompt,
    reference_image_ids,
    caption,
    hashtags,
    music_mood,
    duration_seconds: duration,
    picker_reason,
  })
}
