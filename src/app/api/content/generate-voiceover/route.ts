// src/app/api/content/generate-voiceover
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { ElevenLabsClient } from 'elevenlabs'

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

// Default voice IDs from ElevenLabs free tier
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // George — natural, warm

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id  = String(body.client_id || '').trim().slice(0, 36)
  const item_id    = String(body.item_id || '').trim().slice(0, 36)
  const voiceover  = String(body.voiceover || '').trim().slice(0, 5000)
  const voice_id   = String(body.voice_id || DEFAULT_VOICE_ID).trim().slice(0, 100)

  if (!client_id || !item_id || !voiceover) {
    return NextResponse.json({ error: 'client_id, item_id, and voiceover are required' }, { status: 400 })
  }

  const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })

  let audioBuffer: Buffer
  try {
    const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
      text: voiceover,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    })

    // Collect stream into buffer
    const chunks: Buffer[] = []
    for await (const chunk of audioStream) {
      chunks.push(Buffer.from(chunk))
    }
    audioBuffer = Buffer.concat(chunks)
  } catch (err: any) {
    return NextResponse.json({ error: `Voiceover generation failed: ${err.message}` }, { status: 500 })
  }

  // Upload to Supabase Storage
  const supabase = await getSupabase()
  const filename = `${client_id}/${item_id}-voiceover.mp3`

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: publicUrl } = supabase.storage
    .from('content-videos')
    .getPublicUrl(filename)

  // Log job
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'voiceover',
    model: 'eleven_multilingual_v2',
    cost_eur: (voiceover.length / 1000) * 0.03,
    status: 'completed',
    triggered_by: 'operator',
  })

  return NextResponse.json({ voiceover_url: publicUrl.publicUrl })
}