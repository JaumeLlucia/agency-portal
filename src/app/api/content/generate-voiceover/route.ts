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

// eleven_v3 is ElevenLabs' expressive model: it RENDERS inline performance tags
// like [excited], [whispers], [pause], [laughs] as real acted moments instead of
// reading them literally. It also honors **emphasis** asterisks. This is what
// makes the voiceover sound like a marketing voice actor rather than a TTS robot.
// We keep eleven_multilingual_v2 as a fallback constant in case v3 errors out.
const ELEVENLABS_MODEL          = 'eleven_v3'
const ELEVENLABS_FALLBACK_MODEL = 'eleven_multilingual_v2'

// George — neutral, confident, works across languages. Used when neither the
// request nor the brand profile specifies a preferred voice.
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb'

type Tone = 'energetic' | 'warm' | 'intimate' | 'authoritative' | 'neutral'

// Voice settings tuned for eleven_v3. v3 responds well to slightly higher
// stability than v2 — the expressive range now comes from the inline audio
// tags Claude embeds, not from cranking stability down.
function getVoiceSettings(tone: Tone) {
  switch (tone) {
    case 'energetic':
      // High-energy marketing: food, lifestyle, events. Big style number.
      return { stability: 0.30, similarity_boost: 0.75, style: 0.55, use_speaker_boost: true }
    case 'warm':
      // Storytelling, hospitality, founder. Steady delivery with softness.
      return { stability: 0.50, similarity_boost: 0.80, style: 0.30, use_speaker_boost: true }
    case 'intimate':
      // Close, almost whispered. Wellness, beauty, luxury, personal confession.
      return { stability: 0.65, similarity_boost: 0.80, style: 0.20, use_speaker_boost: true }
    case 'authoritative':
    case 'neutral': // legacy alias
      // Expert-led, B2B, professional services. Calm and steady.
      return { stability: 0.55, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true }
  }
}

// Strips stage directions and camera notes that Claude sometimes bleeds into
// the voiceover. CRITICAL: this function MUST preserve eleven_v3 performance
// markup — bracketed word tags like [excited], [whispers], [pause] and **emphasis**
// asterisks. Those are rendered as real performance by the TTS engine; stripping
// them is what made the voiceover sound flat in the first place.
//
// What is safe to strip:
//   • [0:03] / [0:03-0:07]                  — timestamps (digits only inside brackets)
//   • Lines starting with em-dash           — pure shot direction
//   • Texto overlay: "..." / Sin texto.     — overlay/silence annotations
//   • Spanish/English camera phrases        — Plano cenital, Slow-mo, Cut to, etc.
//
// What MUST stay:
//   • [excited] [whispers] [pause] [laughs] — v3 audio tags
//   • **palabra**                            — v3 emphasis
//   • All other punctuation, including ellipses and em-dashes inside sentences
function cleanVoiceoverForSpeech(raw: string): string {
  let text = raw
    // Remove entire lines whose bracketed content is a TIMESTAMP only.
    // ([0-9:.\-–\s] inside brackets = timestamp; letters = v3 audio tag, leave alone.)
    .replace(/^\s*\[[\d:.\-–\s]+\][^\n]*$/gm, '')
    // Remove inline timestamps anywhere in the line (digits/colons/dashes only inside)
    .replace(/\[[\d:.\-–\s]+\]/g, '')
    // Paragraph-level: remove lines that are purely shot direction (start with "—")
    .replace(/^\s*—\s+[^\n]*$/gm, '')
    // Extract spoken text from on-screen text annotations
    .replace(/Texto overlay:\s*['"]([^'"]*)['"]/gi, '$1')
    .replace(/Texto:\s*['"]([^'"]*)['"]/gi, '$1')
    // Remove "Sin texto. Solo el sonido." meta notes
    .replace(/Sin texto\.\s*/gi, '')
    .replace(/Solo el sonido\.\s*/gi, '')
    // Remove inline visual direction phrases at start of sentences (kept conservative)
    .replace(/\b(Plano cenital|Plano rápido|Plano fijo|Plano grupo|Corte rápido|Corte seco|Close-up extremo|Close-up|Cámara lenta|Slow-mo|Montaje rápido|Quick cuts[^.]*|Beat sincronizado|Money shot|Luz cenital|Ritmo sube|Cut to|fade-in|Fundido)[^.!?\n]*[.!?]?\s*/gi, '')
    // Collapse only excess blank lines (3+ → 2) — keep paragraph breaks intact,
    // they become real beats between shots in v3.
    .replace(/\n{3,}/g, '\n\n')
    // Collapse only horizontal whitespace, never newlines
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

const ALLOWED_TONES: Tone[] = ['energetic', 'warm', 'intimate', 'authoritative', 'neutral']

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const item_id      = String(body.item_id || '').trim().slice(0, 36)
  const rawVoiceover = String(body.voiceover || '').trim().slice(0, 5000)
  const voiceover    = cleanVoiceoverForSpeech(rawVoiceover).slice(0, 5000)
  const requested_voice_id = String(body.voice_id || '').trim().slice(0, 100)
  const language     = String(body.language || detectLanguage(voiceover)).trim().slice(0, 5)
  const tone: Tone   = ALLOWED_TONES.includes(body.tone) ? body.tone : 'energetic'

  if (!client_id || !item_id || !voiceover) {
    return NextResponse.json({ error: 'client_id, item_id, and voiceover are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Brand-aware voice fallback: if the request didn't specify a voice, fall
  // back to the brand's preferred voice. Only if neither is set do we use the
  // hard-coded default. This keeps the same voice across all reels for a brand
  // without the operator needing to re-select it every time.
  let voice_id = requested_voice_id || DEFAULT_VOICE_ID
  if (!requested_voice_id) {
    const { data: brand } = await supabase
      .from('brand_profiles')
      .select('preferred_voice_id')
      .eq('client_id', client_id)
      .single()
    if (brand?.preferred_voice_id) voice_id = String(brand.preferred_voice_id).slice(0, 100)
  }

  const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })
  const settings = getVoiceSettings(tone)

  // mp3_44100_192 = 44.1 kHz / 192 kbps stereo — broadcast-clean for Remotion
  // video assembly and Instagram audio normalization. The v2 default (24 kHz)
  // forced a resample later in the pipeline and thinned the audio.
  const OUTPUT_FORMAT = 'mp3_44100_192'

  // v2 reads audio tags / **emphasis** literally, so when we fall back from v3
  // we have to strip the v3-only markup first.
  function stripV3Markup(text: string): string {
    return text
      .replace(/\[(excited|whispers?|whispered|pause|laughs?|laughing|sighs?|gasps?|shouts?|cheers?|happy|sad|angry|crying|nervous|warm|soft|breathy|emphatic|playful|confident|surprised|disappointed|sarcastic)\]/gi, '')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/[ \t]+/g, ' ')
      .trim()
  }

  async function renderWith(model: string, text: string): Promise<Buffer> {
    const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
      text,
      model_id: model,
      voice_settings: settings,
      output_format: OUTPUT_FORMAT,
    } as any)
    const chunks: Buffer[] = []
    for await (const chunk of audioStream) chunks.push(Buffer.from(chunk))
    return Buffer.concat(chunks)
  }

  // Pull whatever diagnostic info the ElevenLabs SDK attached to the error so
  // 403 / 401 / 429 each show a useful message instead of "Body: {}".
  function describeElevenError(e: any): { status: number | null; detail: string } {
    const status = e?.statusCode ?? e?.status ?? null
    const bodyDetail =
      (typeof e?.body === 'string' && e.body) ||
      (e?.body && typeof e.body === 'object' && JSON.stringify(e.body)) ||
      e?.message ||
      'unknown error'
    return { status, detail: String(bodyDetail).slice(0, 500) }
  }

  let audioBuffer: Buffer
  let modelUsed = ELEVENLABS_MODEL
  try {
    audioBuffer = await renderWith(ELEVENLABS_MODEL, voiceover)
  } catch (errV3: any) {
    const v3Info = describeElevenError(errV3)
    console.error('[generate-voiceover] eleven_v3 failed', { voice_id, ...v3Info })

    // Fall back to multilingual_v2 with the v3 markup stripped. v2 cannot act
    // on audio tags so leaving them in produces literally-spoken "[excited]".
    try {
      const cleanForV2 = stripV3Markup(voiceover)
      audioBuffer = await renderWith(ELEVENLABS_FALLBACK_MODEL, cleanForV2)
      modelUsed = ELEVENLABS_FALLBACK_MODEL
    } catch (errV2: any) {
      const v2Info = describeElevenError(errV2)
      console.error('[generate-voiceover] eleven_multilingual_v2 fallback failed', { voice_id, ...v2Info })

      // Both attempts failed — surface a diagnostic that points at the most
      // common 403 causes so the operator knows where to look in ElevenLabs.
      const hint = (v3Info.status === 403 || v2Info.status === 403)
        ? ` (403 typically means: API key invalid, voice "${voice_id}" not in your VoiceLab, eleven_v3 access not granted on this plan, or character quota exhausted)`
        : ''
      return NextResponse.json({
        error: `Voiceover generation failed: v3=${v3Info.status} ${v3Info.detail} | v2=${v2Info.status} ${v2Info.detail}${hint}`,
        v3_status: v3Info.status,
        v2_status: v2Info.status,
        voice_id_attempted: voice_id,
      }, { status: 500 })
    }
  }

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
      model: `${modelUsed}/${language}/${tone}`,
      cost_eur: (voiceover.length / 1000) * 0.03,
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    voiceover_url: pub.publicUrl,
    language_detected: language,
    tone_used: tone,
    voice_id_used: voice_id,
    model_used: modelUsed,
    voiceover_text: voiceover, // post-cleanup, pre-TTS — exactly what the engine read
  })
}