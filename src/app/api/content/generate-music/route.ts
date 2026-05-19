// src/app/api/content/generate-music/route.ts
//
// Background music generation for reels.
//
// Tier routing:
//   production → ElevenLabs Music direct API (licensed Merlin/Kobalt catalog)
//   test       → MiniMax Music 2.5 via fal.ai (~€0.035/track)
//
// Output: mp3 uploaded to Supabase 'content-videos' bucket, URL stored in
// content_items.assembly_manifest.music_url for Remotion to pick up.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { ElevenLabsMusicProvider } from '@/lib/providers/elevenlabs/elevenLabsMusicProvider'
import { FAL_AUDIO_MODELS } from '@/lib/model-router'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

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
  const body             = await req.json()
  const client_id        = String(body.client_id || '').trim().slice(0, 36)
  const item_id          = String(body.item_id || '').trim().slice(0, 36)
  const mood             = String(body.mood || 'warm upbeat marketing background music, no lyrics').trim().slice(0, 200)
  const duration_seconds = Math.min(Math.max(parseInt(body.duration_seconds) || 30, 5), 120)
  const tier             = body.tier === 'test' ? 'test' : 'production'

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const startTime = Date.now()

  let audioBuffer: Buffer | null = null
  let modelUsed   = ''
  let providerUsed = ''

  if (tier === 'production') {
    // ElevenLabs direct — licensed music catalog
    const provider = new ElevenLabsMusicProvider()
    try {
      const job    = await provider.submit({ text: mood, purpose: 'music', tier: 'production', language: 'en', mood, duration_seconds })
      const result = await provider.poll(job as any)
      if (result.status === 'completed' && result.raw) {
        audioBuffer  = result.raw as Buffer
        modelUsed    = provider.model
        providerUsed = 'elevenlabs'
      } else {
        throw new Error('ElevenLabs Music returned no buffer')
      }
    } catch (err: any) {
      console.error('[generate-music] ElevenLabs Music failed, falling back to MiniMax:', err.message)
    }
  }

  if (!audioBuffer) {
    // MiniMax Music via fal (test tier or prod fallback)
    try {
      const result = await fal.subscribe(FAL_AUDIO_MODELS.MUSIC as any, {
        input: { prompt: mood, duration: duration_seconds },
      }) as any

      const audioUrl: string = result?.data?.audio?.url || result?.audio?.url || ''
      if (!audioUrl) throw new Error('MiniMax Music returned no audio URL')

      const resp = await fetch(audioUrl)
      if (!resp.ok) throw new Error(`MiniMax audio download failed: ${resp.status}`)
      audioBuffer  = Buffer.from(await resp.arrayBuffer())
      modelUsed    = FAL_AUDIO_MODELS.MUSIC
      providerUsed = 'fal'
    } catch (err: any) {
      return NextResponse.json({ error: `Music generation failed: ${err.message}` }, { status: 500 })
    }
  }

  const latency_ms = Date.now() - startTime
  const filename   = `${client_id}/${item_id}-music.mp3`

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)
  const music_url = pub.publicUrl

  // Merge music_url into assembly_manifest
  const { data: existing } = await supabase
    .from('content_items')
    .select('assembly_manifest')
    .eq('id', item_id)
    .single()

  const currentManifest = typeof existing?.assembly_manifest === 'string'
    ? (() => { try { return JSON.parse(existing.assembly_manifest) } catch { return {} } })()
    : (existing?.assembly_manifest || {})

  await supabase
    .from('content_items')
    .update({
      assembly_manifest: { ...currentManifest, music_url },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type:     'music',
      model:        modelUsed,
      provider:     providerUsed,
      tier,
      latency_ms,
      cost_eur:     providerUsed === 'elevenlabs' ? (duration_seconds / 60) * 0.80 : 0.035,
      status:       'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    music_url,
    model_used:   modelUsed,
    provider_used: providerUsed,
    tier_used:    tier,
    duration:     duration_seconds,
    latency_ms,
  })
}
