// src/app/api/content/generate-reel/add-voiceover/route.ts
//
// Layers an ElevenLabs voiceover on top of an existing Seedance reel.
//
// POST { item_id, voiceover_script, tone?, voice_id? }
//   1. Generates audio via /api/content/generate-voiceover (ElevenLabs v3 → v2 chain)
//   2. Downloads voiceover.mp3 + current video.mp4 from Supabase Storage
//   3. Single ffmpeg call: duck original audio to 0.15, overlay voiceover at 1.0
//   4. Re-uploads mixed MP4 to Supabase Storage (replaces video_url)
//   5. Updates content_items.video_url + voiceover_url

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { exec } from 'child_process'
import { promisify } from 'util'
import { writeFile, unlink, readFile, mkdir } from 'fs/promises'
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

  const body             = await req.json()
  const item_id          = String(body.item_id || '').trim().slice(0, 36)
  const voiceover_script = String(body.voiceover_script || '').trim().slice(0, 5000)
  const tone             = String(body.tone || 'energetic').trim()
  const voice_id         = String(body.voice_id || '').trim().slice(0, 100)

  if (!item_id || !voiceover_script) {
    return NextResponse.json({ error: 'item_id and voiceover_script are required' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: item } = await supabase
    .from('content_items')
    .select('id, client_id, video_url')
    .eq('id', item_id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }
  if (!item.video_url) {
    return NextResponse.json({ error: 'No video available to add voiceover to' }, { status: 400 })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''

  // ── Step 1: Generate voiceover via existing chain ────────────────────────────
  const voiceoverRes = await fetch(`${appUrl}/api/content/generate-voiceover`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': secret,
    },
    body: JSON.stringify({
      client_id: item.client_id,
      item_id,
      voiceover: voiceover_script,
      tone,
      ...(voice_id ? { voice_id } : {}),
      tier: 'production',
    }),
  })

  if (!voiceoverRes.ok) {
    const d: any = await voiceoverRes.json().catch(() => ({}))
    return NextResponse.json({ error: `Voiceover generation failed: ${d?.error || voiceoverRes.status}` }, { status: 500 })
  }

  const voiceoverData: any = await voiceoverRes.json()
  const voiceover_url: string = voiceoverData.voiceover_url
  if (!voiceover_url) {
    return NextResponse.json({ error: 'Voiceover generation returned no URL' }, { status: 500 })
  }

  // ── Step 2: Download both files ──────────────────────────────────────────────
  const [videoRes, audioRes] = await Promise.all([
    fetch(item.video_url),
    fetch(voiceover_url),
  ])

  if (!videoRes.ok) {
    return NextResponse.json({ error: `Could not download video: ${videoRes.status}` }, { status: 500 })
  }
  if (!audioRes.ok) {
    return NextResponse.json({ error: `Could not download audio: ${audioRes.status}` }, { status: 500 })
  }

  const videoBuffer = Buffer.from(await videoRes.arrayBuffer())
  const audioBuffer = Buffer.from(await audioRes.arrayBuffer())

  // ── Step 3: Mix with ffmpeg ──────────────────────────────────────────────────
  const tmpDir = join(tmpdir(), `reel-vo-${Date.now()}`)
  await mkdir(tmpDir, { recursive: true })

  const videoPath  = join(tmpDir, 'input.mp4')
  const audioPath  = join(tmpDir, 'voiceover.mp3')
  const outputPath = join(tmpDir, 'output.mp4')

  await Promise.all([
    writeFile(videoPath, videoBuffer),
    writeFile(audioPath, audioBuffer),
  ])

  // Duck background audio to 0.15, voiceover at full 1.0.
  // amerge + pan ensures both streams survive even if the video has no separate audio track.
  const ffmpegCmd = [
    'ffmpeg -y',
    `-i "${videoPath}"`,
    `-i "${audioPath}"`,
    '-filter_complex',
    '"[0:a]volume=0.15[bg];[1:a]volume=1.0[vo];[bg][vo]amix=inputs=2:duration=first:dropout_transition=0[aout]"',
    '-map 0:v',
    '-map "[aout]"',
    '-c:v copy',
    '-c:a aac',
    '-shortest',
    `"${outputPath}"`,
  ].join(' ')

  try {
    await execAsync(ffmpegCmd, { timeout: 60_000 })
  } catch (err: any) {
    // Clean up temp files
    await Promise.allSettled([unlink(videoPath), unlink(audioPath)])
    return NextResponse.json({ error: `ffmpeg mixing failed: ${err.message?.slice(0, 400)}` }, { status: 500 })
  }

  const outputBuffer = await readFile(outputPath)
  await Promise.allSettled([unlink(videoPath), unlink(audioPath), unlink(outputPath)])

  // ── Step 4: Upload mixed MP4 to Supabase Storage ─────────────────────────────
  const filename = `${item.client_id}/${item_id}.mp4`
  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, outputBuffer, { contentType: 'video/mp4', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)
  const mixedVideoUrl = pub.publicUrl

  // ── Step 5: Update content_items ─────────────────────────────────────────────
  await supabase
    .from('content_items')
    .update({
      video_url:     mixedVideoUrl,
      voiceover_url: voiceover_url,
      updated_at:    new Date().toISOString(),
    })
    .eq('id', item_id)

  return NextResponse.json({
    video_url:     mixedVideoUrl,
    voiceover_url: voiceover_url,
    model_used:    voiceoverData.model_used,
  })
}
