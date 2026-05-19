// src/app/api/content/generate-sfx/route.ts
//
// One-shot sound effect generation for reels.
// Uses ElevenLabs Sound Effects API for both tiers (cheap, licensed catalog).
// Output appended to content_items.assembly_manifest.sfx_urls[] for Remotion.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { ElevenLabsSfxProvider } from '@/lib/providers/elevenlabs/elevenLabsSfxProvider'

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

export async function POST(req: NextRequest) {
  const body             = await req.json()
  const client_id        = String(body.client_id || '').trim().slice(0, 36)
  const item_id          = String(body.item_id || '').trim().slice(0, 36)
  const description      = String(body.description || '').trim().slice(0, 200)
  const duration_seconds = Math.min(Math.max(parseInt(body.duration_seconds) || 3, 1), 22)

  if (!client_id || !item_id || !description) {
    return NextResponse.json({ error: 'client_id, item_id, and description are required' }, { status: 400 })
  }

  const supabase   = await getSupabase()
  const provider   = new ElevenLabsSfxProvider()
  const startTime  = Date.now()

  let audioBuffer: Buffer
  try {
    const job    = await provider.submit({ text: description, purpose: 'sfx', tier: 'production', language: 'en', duration_seconds })
    const result = await provider.poll(job as any)
    if (result.status !== 'completed' || !result.raw) {
      throw new Error(result.error || 'SFX generation failed')
    }
    audioBuffer = result.raw as Buffer
  } catch (err: any) {
    return NextResponse.json({ error: `SFX generation failed: ${err.message}` }, { status: 500 })
  }

  const latency_ms = Date.now() - startTime
  const timestamp  = Date.now()
  const filename   = `${client_id}/${item_id}-sfx-${timestamp}.mp3`

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)
  const sfx_url = pub.publicUrl

  // Append sfx_url to assembly_manifest.sfx_urls[]
  const { data: existing } = await supabase
    .from('content_items')
    .select('assembly_manifest')
    .eq('id', item_id)
    .single()

  const currentManifest = typeof existing?.assembly_manifest === 'string'
    ? (() => { try { return JSON.parse(existing.assembly_manifest) } catch { return {} } })()
    : (existing?.assembly_manifest || {})

  const sfx_urls: string[] = Array.isArray(currentManifest.sfx_urls)
    ? [...currentManifest.sfx_urls, sfx_url]
    : [sfx_url]

  await supabase
    .from('content_items')
    .update({
      assembly_manifest: { ...currentManifest, sfx_urls },
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type:     'sfx',
      model:        provider.model,
      provider:     provider.name,
      tier:         'production',
      latency_ms,
      cost_eur:     0.20,
      status:       'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    sfx_url,
    sfx_urls,
    description,
    latency_ms,
  })
}
