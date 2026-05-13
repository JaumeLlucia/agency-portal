// src/app/api/content/generate-voiceover/route.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { ElevenLabsClient } from 'elevenlabs'

// ElevenLabs TTS streaming + Supabase upload can take 15-30s for long scripts.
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

const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // George

// Romance languages need lower stability for natural prosody
function getVoiceSettings(language: string) {
  const isRomance = ['ca', 'es', 'fr', 'it', 'pt', 'gl'].includes(language)
  if (isRomance) {
    return {
      stability: 0.35,
      similarity_boost: 0.85,
      style: 0.20,
      use_speaker_boost: true,
    }
  }
  return {
    stability: 0.50,
    similarity_boost: 0.75,
    style: 0.0,
    use_speaker_boost: true,
  }
}

// Strips stage directions, timestamps, and camera notes that Claude sometimes
// bleeds into the voiceover field. Keeps only the words meant to be spoken.
function cleanVoiceoverForSpeech(raw: string): string {
  let text = raw
    // Remove timestamp markers like [0:03–0:07] or [0:03-0:07]
    .replace(/\[\d{1,2}:\d{2}\s*[–\-]\s*\d{1,2}:\d{2}\]/g, '')
    // Paragraph-level: remove lines that are purely shot direction (start with "—" after cleaning)
    .replace(/^\s*—\s*[^\n]*/gm, '')
    // Extract spoken text from on-screen text annotations
    .replace(/Texto overlay:\s*['"]([^'"]*)['"]/gi, '$1')
    .replace(/Texto:\s*['"]([^'"]*)['"]/gi, '$1')
    // Remove "Sin texto. Solo el sonido." meta notes
    .replace(/Sin texto\.\s*/gi, '')
    .replace(/Solo el sonido\.\s*/gi, '')
    // Remove inline visual direction phrases at start of sentences
    .replace(/\b(Plano cenital|Plano rápido|Plano fijo|Corte rápido|Corte seco|Corte\.|Close-up extremo|Close-up|Cámara lenta|Quick cuts[^.]*|Beat sincronizado|Money shot|Luz cenital|Ritmo sube|Burbujeo|slow motion|fade-in)[^.!?]*[.!?]?\s*/gi, '')
    // Collapse resulting whitespace
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
  return text
}

// Lightweight language detection — Catalan-specific markers
function detectLanguage(text: string): string {
  const catalanWords = /\b(però|perquè|això|també|aquí|quan|amb|dels|les|molt|tots|podem|volem|tenim|avui|ahir|demà|mercat|cuina|taula|pagès|sabor|verdura|feina|portes|casa|ametller|botifarra|mongetes|escalivada)\b/i
  const spanishWords = /\b(pero|porque|esto|también|cuando|con|los|muy|todos|podemos|queremos|tenemos|hoy|ayer|mañana|mercado|cocina|mesa|agricultor|trabajo)\b/i

  const catScore = (text.match(catalanWords) || []).length
  const esScore = (text.match(spanishWords) || []).length

  if (catScore > esScore && catScore >= 2) return 'ca'
  if (esScore >= 2) return 'es'
  return 'en'
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id = String(body.item_id || '').trim().slice(0, 36)
  const rawVoiceover = String(body.voiceover || '').trim().slice(0, 5000)
  const voiceover = cleanVoiceoverForSpeech(rawVoiceover).slice(0, 5000)
  const voice_id = String(body.voice_id || DEFAULT_VOICE_ID).trim().slice(0, 100)
  const language = String(body.language || detectLanguage(voiceover)).trim().slice(0, 5)

  if (!client_id || !item_id || !voiceover) {
    return NextResponse.json({ error: 'client_id, item_id, and voiceover are required' }, { status: 400 })
  }

  const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })
  const settings = getVoiceSettings(language)

  let audioBuffer: Buffer
  try {
    const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
      text: voiceover,
      model_id: 'eleven_turbo_v2_5',
      voice_settings: settings,
    })

    const chunks: Buffer[] = []
    for await (const chunk of audioStream) {
      chunks.push(Buffer.from(chunk))
    }
    audioBuffer = Buffer.concat(chunks)
  } catch (err: any) {
    return NextResponse.json({ error: `Voiceover generation failed: ${err.message}` }, { status: 500 })
  }

  const supabase = await getSupabase()
  const filename = `${client_id}/${item_id}-voiceover.mp3`

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)

  // Persist voiceover_url to content_items so the review page can display the player
  await supabase
    .from('content_items')
    .update({ voiceover_url: pub.publicUrl, updated_at: new Date().toISOString() })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type: 'voiceover',
      model: `eleven_multilingual_v2/${language}`,
      cost_eur: (voiceover.length / 1000) * 0.03,
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    voiceover_url: pub.publicUrl,
    language_detected: language,
  })
}