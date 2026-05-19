// src/app/api/content/generate-voiceover/route.ts
//
// Multi-provider voiceover generation with tier-aware model chain:
//
//   Production (ES/EN): ElevenLabs v3 → MiniMax Speech HD (fal) → ElevenLabs v2
//   Production (CA):    ElevenLabs v3 → ElevenLabs v2 (MiniMax has no Catalan)
//   Test (ES/EN):       MiniMax Speech HD (fal) → ElevenLabs v2
//   Test (CA):          ElevenLabs v3 → ElevenLabs v2
//
// v3 renders inline performance tags [excited], [whispers], **emphasis** as real
// acted moments. The cleanVoiceoverForSpeech() normaliser strips any forbidden
// characters (colons, semicolons, parentheticals) that ElevenLabs reads literally.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { ElevenLabsClient } from 'elevenlabs'
import { fal } from '@fal-ai/client'
import { audioModelChain, FAL_AUDIO_MODELS, type Language } from '@/lib/model-router'
import { verifyVoiceover } from '@/lib/providers/whisper/whisperVerifier'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

fal.config({ credentials: process.env.FAL_API_KEY! })

// George — neutral, confident, works across languages
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb'

type Tone = 'energetic' | 'warm' | 'intimate' | 'authoritative' | 'neutral'
type Tier = 'production' | 'test'

const ALLOWED_TONES: Tone[] = ['energetic', 'warm', 'intimate', 'authoritative', 'neutral']
const ALLOWED_TIERS: Tier[] = ['production', 'test']

// ElevenLabs v3 voice settings tuned for marketing/brand content.
// v3 expressive range comes from inline audio tags — stability doesn't need to
// be cranked down to get emotion.
function getVoiceSettings(tone: Tone) {
  switch (tone) {
    case 'energetic':
      return { stability: 0.30, similarity_boost: 0.75, style: 0.55, use_speaker_boost: true }
    case 'warm':
      return { stability: 0.50, similarity_boost: 0.80, style: 0.30, use_speaker_boost: true }
    case 'intimate':
      return { stability: 0.65, similarity_boost: 0.80, style: 0.20, use_speaker_boost: true }
    case 'authoritative':
    case 'neutral':
      return { stability: 0.55, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true }
  }
}

// Aggressive normaliser — strips everything the TTS engine would read literally.
//
// CRITICAL: preserve v3 performance markup:
//   [excited] [whispers] [pause] etc. — rendered as real performance by v3
//   **word** — v3 emphasis
//
// Strip:
//   - ALL parentheticals (stage notes written as prose inside brackets)
//   - Timestamps [0:03], [0:03–0:07] (digits/dashes only inside brackets)
//   - Lines starting with em-dash (shot direction)
//   - Overlay annotations "Texto overlay: '...'"
//   - Colons and semicolons → period (v3 reads these as literal characters)
//   - Ellipsis normalisation (3+ dots → …)
//   - Camera direction phrases
function cleanVoiceoverForSpeech(raw: string): string {
  return raw
    // Remove timestamp-only bracket lines
    .replace(/^\s*\[[\d:.\-–\s]+\][^\n]*$/gm, '')
    // Remove inline timestamp-only brackets
    .replace(/\[[\d:.\-–\s]+\]/g, '')
    // Remove shot direction lines (start with em-dash)
    .replace(/^\s*—\s+[^\n]*$/gm, '')
    // Remove parenthetical stage notes — these get read as words
    .replace(/\(([^)]{0,200})\)/g, '')
    // Extract text from overlay annotations
    .replace(/Texto overlay:\s*['"]([^'"]*)['"]/gi, '$1')
    .replace(/Texto:\s*['"]([^'"]*)['"]/gi, '$1')
    // Remove silence/sound meta notes
    .replace(/Sin texto\.\s*/gi, '')
    .replace(/Solo el sonido\.\s*/gi, '')
    // ── THE PRIMARY FIX: colon and semicolon → period ──────────────────────
    // ElevenLabs v3 reads these as "dos puntos" / "punto y coma" literally.
    .replace(/[:;]\s+/g, '. ')
    .replace(/[:;]$/gm, '.')
    // Remove camera direction phrases
    .replace(/\b(Plano cenital|Plano rápido|Plano fijo|Plano grupo|Corte rápido|Corte seco|Close-up extremo|Close-up|Cámara lenta|Slow-mo|Montaje rápido|Quick cuts[^.]*|Beat sincronizado|Money shot|Luz cenital|Ritmo sube|Cut to|fade-in|Fundido)[^.!?\n]*[.!?]?\s*/gi, '')
    // Normalise ellipses
    .replace(/\.{3,}/g, '…')
    // Standardise em-dash spacing
    .replace(/\s+—\s+/g, ' — ')
    // Collapse excess blank lines (3+ → 2) — paragraph breaks = real beats in v3
    .replace(/\n{3,}/g, '\n\n')
    // Collapse horizontal whitespace only
    .replace(/[ \t]+/g, ' ')
    .trim()
}

// Strip v3-specific markup before sending to v2 (which reads tags literally).
function stripV3Markup(text: string): string {
  return text
    .replace(/\[(excited|energetic|happy|smiling|warm|soft|gentle|intimate|serious|authoritative|confident|matter-of-fact|curious|surprised|playful|sarcastic|whispers?|whispered|sighs?|laughs?|laughing|chuckles?|gasps?|shouts?|cheers?|pause|fast|slow)\]/gi, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

// Lightweight language detection
function detectLanguage(text: string): Language {
  const catalanWords = /\b(però|perquè|això|també|aquí|quan|amb|dels|les|molt|tots|podem|volem|tenim|avui|ahir|demà|mercat|cuina|taula|pagès|sabor|verdura|feina|portes|casa|ametller|botifarra|mongetes|escalivada)\b/i
  const spanishWords = /\b(pero|porque|esto|también|cuando|con|los|muy|todos|podemos|queremos|tenemos|hoy|ayer|mañana|mercado|cocina|mesa|agricultor|trabajo)\b/i

  const catScore = (text.match(catalanWords) || []).length
  const esScore  = (text.match(spanishWords) || []).length

  if (catScore > esScore && catScore >= 2) return 'ca'
  if (esScore >= 2) return 'es'
  return 'en'
}

// Pull diagnostic info from an ElevenLabs SDK error
function describeElevenError(e: any): { status: number | null; detail: string } {
  const status = e?.statusCode ?? e?.status ?? null
  const bodyDetail =
    (typeof e?.body === 'string' && e.body) ||
    (e?.body && typeof e.body === 'object' && JSON.stringify(e.body)) ||
    e?.message ||
    'unknown error'
  return { status, detail: String(bodyDetail).slice(0, 500) }
}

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

// mp3_44100_192 = 44.1 kHz / 192 kbps — broadcast-clean for Remotion assembly
const OUTPUT_FORMAT = 'mp3_44100_192'

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id         = String(body.client_id || '').trim().slice(0, 36)
  const item_id           = String(body.item_id || '').trim().slice(0, 36)
  const rawVoiceover      = String(body.voiceover || '').trim().slice(0, 5000)
  const voiceover         = cleanVoiceoverForSpeech(rawVoiceover).slice(0, 5000)
  const requested_voice_id = String(body.voice_id || '').trim().slice(0, 100)
  const language: Language = (['es', 'en', 'ca'].includes(body.language) ? body.language : detectLanguage(voiceover)) as Language
  const tone: Tone         = ALLOWED_TONES.includes(body.tone) ? body.tone : 'energetic'
  const tier: Tier         = ALLOWED_TIERS.includes(body.tier) ? body.tier : 'production'

  if (!client_id || !item_id || !voiceover) {
    return NextResponse.json({ error: 'client_id, item_id, and voiceover are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Brand-aware voice fallback: if no voice specified, use brand's preferred voice
  let voice_id = requested_voice_id || DEFAULT_VOICE_ID
  if (!requested_voice_id) {
    const { data: brand } = await supabase
      .from('brand_profiles')
      .select('preferred_voice_id')
      .eq('client_id', client_id)
      .single()
    if (brand?.preferred_voice_id) voice_id = String(brand.preferred_voice_id).slice(0, 100)
  }

  const chain = audioModelChain({ tier, language })
  const settings = getVoiceSettings(tone)

  let audioBuffer: Buffer | null = null
  let modelUsed   = ''
  let providerUsed = ''
  let fallbackUsed = false
  const startTime = Date.now()
  const errors: string[] = []

  for (let i = 0; i < chain.length; i++) {
    const step = chain[i]
    if (i > 0) fallbackUsed = true

    try {
      if (step.provider === 'elevenlabs') {
        const textToSend = (step.model === 'eleven_multilingual_v2')
          ? stripV3Markup(voiceover)
          : voiceover

        const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })
        const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
          text: textToSend,
          model_id: step.model,
          voice_settings: settings,
          output_format: OUTPUT_FORMAT,
        } as any)

        const chunks: Buffer[] = []
        for await (const chunk of audioStream) chunks.push(Buffer.from(chunk))
        audioBuffer = Buffer.concat(chunks)
        modelUsed   = step.model
        providerUsed = 'elevenlabs'
        break

      } else if (step.provider === 'fal' && step.model === FAL_AUDIO_MODELS.MINIMAX_SPEECH_HD) {
        // MiniMax Speech 02 HD via fal.ai — does not support audio tags, strip v3 markup
        const cleanText = stripV3Markup(voiceover)
        const result = await fal.subscribe(step.model as any, {
          input: {
            text: cleanText,
            voice_id: 'default',
            language_code: language === 'ca' ? 'es' : language, // MiniMax: ca → es fallback
            speed: tone === 'energetic' ? 1.1 : tone === 'intimate' ? 0.9 : 1.0,
            output_format: 'mp3',
          },
        }) as any

        const audioUrl: string = result?.data?.audio?.url || result?.audio?.url || ''
        if (!audioUrl) throw new Error('MiniMax returned no audio URL')

        const resp = await fetch(audioUrl)
        if (!resp.ok) throw new Error(`Audio download failed: ${resp.status}`)
        audioBuffer  = Buffer.from(await resp.arrayBuffer())
        modelUsed    = step.model
        providerUsed = 'fal'
        break
      }
    } catch (err: any) {
      const info = step.provider === 'elevenlabs'
        ? describeElevenError(err)
        : { status: null, detail: err?.message || String(err) }
      console.error(`[generate-voiceover] ${step.provider}/${step.model} failed`, info)
      errors.push(`${step.model}: ${info.detail.slice(0, 200)}`)
    }
  }

  if (!audioBuffer) {
    return NextResponse.json({
      error: `All voiceover providers failed. ${errors.join(' | ')}`,
      chain_attempted: chain.map(s => `${s.provider}/${s.model}`),
    }, { status: 500 })
  }

  const latency_ms = Date.now() - startTime
  const filename = `${client_id}/${item_id}-voiceover.mp3`

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)

  // Optional Whisper post-verification (enabled via WHISPER_VERIFY=true env flag)
  let whisperResult: Awaited<ReturnType<typeof verifyVoiceover>> | null = null
  try {
    whisperResult = await verifyVoiceover(pub.publicUrl, voiceover)
  } catch { /* non-critical */ }

  // Persist voiceover_url for review page audio player
  await supabase
    .from('content_items')
    .update({ voiceover_url: pub.publicUrl, updated_at: new Date().toISOString() })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type:      'voiceover',
      model:         modelUsed,
      provider:      providerUsed,
      tier,
      latency_ms,
      fallback_used: fallbackUsed,
      cost_eur:      (voiceover.length / 1000) * (providerUsed === 'fal' ? 0.10 : 0.05),
      status:        'completed',
      triggered_by:  'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    voiceover_url:    pub.publicUrl,
    language_detected: language,
    tone_used:        tone,
    tier_used:        tier,
    voice_id_used:    voice_id,
    model_used:       modelUsed,
    provider_used:    providerUsed,
    fallback_used:    fallbackUsed,
    latency_ms,
    voiceover_text:   voiceover, // post-cleanup, pre-TTS — exactly what the engine read
    ...(whisperResult ? {
      whisper_verified: whisperResult.verified,
      whisper_wer:      whisperResult.wer,
    } : {}),
  })
}
