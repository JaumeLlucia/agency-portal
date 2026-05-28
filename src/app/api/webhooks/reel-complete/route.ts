// src/app/api/webhooks/reel-complete/route.ts
//
// Called when fal.ai (or WF-REEL-POLL status endpoint) signals that a Seedance reel
// is ready. Also called directly by the status polling endpoint if the fal callback
// was dropped.
//
// POST { item_id, job_id, video_url }
//   1. Downloads MP4 from fal URL → uploads to Supabase Storage content-videos/{client_id}/{item_id}.mp4
//   2. Extracts first frame via ffmpeg → uploads to content-images/{client_id}/{item_id}-cover.jpg
//   3. Updates content_items: video_url, image_url, status='in_review'
//   4. Creates operator_notifications row

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { exec } from 'child_process'
import { promisify } from 'util'
import { writeFile, readFile, unlink, mkdir } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { timingSafeEqual } from 'crypto'

export const runtime = 'nodejs'
export const maxDuration = 120

const execAsync = promisify(exec)

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  if (!incoming) return false
  try {
    const a = Buffer.from(incoming)
    const b = Buffer.from(secret)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body      = await req.json()
  const item_id   = String(body.item_id || '').trim().slice(0, 36)
  const job_id    = String(body.job_id || '').trim()
  const video_url = String(body.video_url || '').trim()

  if (!item_id || !video_url) {
    return NextResponse.json({ error: 'item_id and video_url are required' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: item } = await supabase
    .from('content_items')
    .select('id, client_id, status, title, platform, video_url')
    .eq('id', item_id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  // Idempotency — only process once
  if (item.status === 'in_review' && item.video_url) {
    console.log(`[reel-complete] item ${item_id} already in_review, skipping`)
    return NextResponse.json({ ok: true, skipped: true })
  }

  // ── Step 1: Download MP4 from fal ────────────────────────────────────────────
  let videoBuffer: Buffer
  try {
    const videoRes = await fetch(video_url)
    if (!videoRes.ok) throw new Error(`fal video download failed: ${videoRes.status}`)
    videoBuffer = Buffer.from(await videoRes.arrayBuffer())
  } catch (err: any) {
    console.error('[reel-complete] video download failed:', err.message)
    await supabase
      .from('content_items')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', item_id)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }

  // ── Step 2: Upload MP4 to Supabase Storage ────────────────────────────────────
  const videoFilename = `${item.client_id}/${item_id}.mp4`
  const { error: videoUploadError } = await supabase.storage
    .from('content-videos')
    .upload(videoFilename, videoBuffer, { contentType: 'video/mp4', upsert: true })

  if (videoUploadError) {
    console.error('[reel-complete] video upload error:', videoUploadError.message)
    await supabase
      .from('content_items')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', item_id)
    return NextResponse.json({ error: `Storage upload failed: ${videoUploadError.message}` }, { status: 500 })
  }

  const { data: videoPub } = supabase.storage.from('content-videos').getPublicUrl(videoFilename)
  const storedVideoUrl = videoPub.publicUrl

  // ── Step 3: Extract cover frame via ffmpeg ────────────────────────────────────
  let coverUrl: string | null = null
  const tmpDir = join(tmpdir(), `reel-cover-${Date.now()}`)
  await mkdir(tmpDir, { recursive: true })
  const tmpVideo  = join(tmpDir, 'input.mp4')
  const tmpCover  = join(tmpDir, 'cover.jpg')

  try {
    await writeFile(tmpVideo, videoBuffer)
    // Extract first keyframe — faster than seeking to 0s on all codecs
    await execAsync(
      `ffmpeg -y -i "${tmpVideo}" -vf "select=eq(n\\,0)" -frames:v 1 -q:v 2 "${tmpCover}"`,
      { timeout: 30_000 }
    )
    const coverBuffer = await readFile(tmpCover)
    const coverFilename = `${item.client_id}/${item_id}-cover.jpg`

    const { error: coverUploadError } = await supabase.storage
      .from('content-images')
      .upload(coverFilename, coverBuffer, { contentType: 'image/jpeg', upsert: true })

    if (!coverUploadError) {
      const { data: coverPub } = supabase.storage.from('content-images').getPublicUrl(coverFilename)
      coverUrl = coverPub.publicUrl
    }
  } catch (err: any) {
    // Non-critical — reel still works without a cover thumbnail
    console.warn('[reel-complete] cover extraction failed (non-critical):', err.message)
  } finally {
    await Promise.allSettled([
      unlink(tmpVideo).catch(() => {}),
      unlink(tmpCover).catch(() => {}),
    ])
  }

  // ── Step 4: Update content_items ─────────────────────────────────────────────
  const updates: Record<string, any> = {
    video_url:  storedVideoUrl,
    status:     'in_review',
    updated_at: new Date().toISOString(),
  }
  if (coverUrl) updates.image_url = coverUrl

  await supabase
    .from('content_items')
    .update(updates)
    .eq('id', item_id)

  // Update generation_jobs record if it exists
  if (job_id) {
    await supabase
      .from('generation_jobs')
      .update({ status: 'completed', updated_at: new Date().toISOString() })
      .eq('item_id', item_id)
      .eq('job_type', 'reel')
      .in('status', ['pending', 'generating'])
  }

  // ── Step 5: Operator notification ────────────────────────────────────────────
  try {
    await supabase.from('operator_notifications').insert({
      client_id:    item.client_id,
      item_id,
      type:         'reel_ready',
      message:      `Reel ready for review: ${item.title || item_id}`,
      is_read:      false,
      created_at:   new Date().toISOString(),
    })
  } catch { /* non-critical — table may not exist yet */ }

  console.log(`[reel-complete] item ${item_id} → in_review | video: ${storedVideoUrl} | cover: ${coverUrl || 'none'}`)

  return NextResponse.json({
    ok:        true,
    item_id,
    video_url: storedVideoUrl,
    cover_url: coverUrl,
  })
}
