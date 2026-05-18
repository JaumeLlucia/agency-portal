/**
 * TTS Provider Abstraction
 *
 * Unified interface over multiple text-to-speech backends. All generation
 * endpoints import from here — never instantiate a provider directly in a route.
 *
 * Provider selection is made by routeReelGeneration() in model-router.ts.
 * The route passes the provider ID; this module creates the right adapter.
 *
 * Provider hierarchy:
 *   PRO  → ElevenLabs v3 (eleven_v3) — best ES+EN prosody, voice clone, audio tags
 *   TEST → OpenAI gpt-4o-mini-tts   — $0.015/min, fast, good enough for review
 *   FALL → MiniMax Speech-02-HD      — fal.ai, Speech Arena #1 (ELO 1163)
 *   CA   → Azure Neural (ca-ES)      — only engine with native Catalan (optional)
 */

import { fal } from '@fal-ai/client'
import { ElevenLabsClient } from 'elevenlabs'
import type { TTSProviderID } from './model-router'

fal.config({ credentials: process.env.FAL_API_KEY! })

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

export interface TTSSynthesisInput {
  /** Plain-text spoken lines — audio tags like [excited] and **emphasis** allowed,
   *  but NO em-dashes, NO ellipses, NO parentheses. Engine reads those literally. */
  text:     string
  voiceId:  string          // ElevenLabs voice ID or provider-equivalent
  tone:     'energetic' | 'warm' | 'intimate' | 'authoritative' | 'neutral'
  language: string          // 'es' | 'en' | 'ca' | etc.
}

export interface TTSSynthesisResult {
  audioBuffer:       Buffer
  modelUsed:         string
  providerUsed:      TTSProviderID
  characterCount:    number
  estimatedCostEur:  number
}

// ─────────────────────────────────────────────────────────────────────────────
// ELEVENLABS V3 PROVIDER (PRO)
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // George — neutral, confident

function getElevenVoiceSettings(tone: TTSSynthesisInput['tone']) {
  switch (tone) {
    case 'energetic':    return { stability: 0.30, similarity_boost: 0.75, style: 0.55, use_speaker_boost: true }
    case 'warm':         return { stability: 0.50, similarity_boost: 0.80, style: 0.30, use_speaker_boost: true }
    case 'intimate':     return { stability: 0.65, similarity_boost: 0.80, style: 0.20, use_speaker_boost: true }
    case 'authoritative':
    case 'neutral':
    default:             return { stability: 0.55, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true }
  }
}

// v2 cannot act on [audio tags] or **emphasis** — strips them before sending
function stripV3Markup(text: string): string {
  return text
    .replace(/\[(excited|whispers?|whispered|pause|laughs?|laughing|sighs?|gasps?|shouts?|cheers?|happy|sad|angry|crying|nervous|warm|soft|breathy|emphatic|playful|confident|surprised|disappointed|sarcastic|energetic|slow|fast|matter-of-fact|authoritative|gentle|intimate|smiling|curious|serious)\]/gi, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

async function elevenLabsV3Synthesize(input: TTSSynthesisInput): Promise<TTSSynthesisResult> {
  const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })
  const voice_id   = input.voiceId || DEFAULT_VOICE_ID
  const settings   = getElevenVoiceSettings(input.tone)

  async function renderWith(model: string, text: string): Promise<Buffer> {
    const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
      text,
      model_id:       model,
      voice_settings: settings,
      output_format:  'mp3_44100_192',
    } as any)
    const chunks: Buffer[] = []
    for await (const chunk of audioStream) chunks.push(Buffer.from(chunk))
    return Buffer.concat(chunks)
  }

  let audioBuffer: Buffer
  let modelUsed = 'eleven_v3'
  try {
    audioBuffer = await renderWith('eleven_v3', input.text)
  } catch (errV3: any) {
    // Fall back to v2 — strip markup first or it reads tags literally
    try {
      const clean = stripV3Markup(input.text)
      audioBuffer  = await renderWith('eleven_multilingual_v2', clean)
      modelUsed    = 'eleven_multilingual_v2'
    } catch (errV2: any) {
      const hint = (errV3?.statusCode === 403 || errV2?.statusCode === 403)
        ? ' (403: check API key, voice VoiceLab access, v3 plan eligibility, or quota)'
        : ''
      throw new Error(
        `ElevenLabs failed — v3: ${errV3?.message} | v2: ${errV2?.message}${hint}`
      )
    }
  }

  const chars = input.text.length
  return {
    audioBuffer,
    modelUsed,
    providerUsed:     'elevenlabs',
    characterCount:   chars,
    estimatedCostEur: chars * 0.0003,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// OPENAI GPT-4O-MINI-TTS PROVIDER (TEST)
// $0.015/min — cheap, fast, good for pipeline testing. No voice cloning.
// Voice mapping from ElevenLabs tone → OpenAI voice persona.
// ─────────────────────────────────────────────────────────────────────────────

const OPENAI_VOICE_MAP: Record<TTSSynthesisInput['tone'], string> = {
  energetic:    'nova',      // upbeat, enthusiastic
  warm:         'shimmer',   // friendly, soft
  intimate:     'alloy',     // calm, measured
  authoritative:'onyx',      // deep, authoritative
  neutral:      'echo',      // balanced
}

// OpenAI does not render [audio tags] — strip them before sending
function stripAllMarkup(text: string): string {
  return text
    .replace(/\[[\w\s]+\]/g, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

async function openAITTSSynthesize(input: TTSSynthesisInput): Promise<TTSSynthesisResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY not set — cannot use OpenAI TTS test tier')
  }

  const voice   = OPENAI_VOICE_MAP[input.tone] ?? 'nova'
  const cleanText = stripAllMarkup(input.text)

  // Natural-language delivery instruction passed as `instructions` param
  const langNote  = input.language === 'es' ? 'Speak in Spanish with natural Latin marketing energy. ' : ''
  const toneNote  = input.tone === 'energetic' ? 'Be upbeat and enthusiastic.'
    : input.tone === 'warm'   ? 'Be warm and inviting.'
    : input.tone === 'intimate' ? 'Speak softly and intimately.'
    : 'Speak with authority and confidence.'

  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method:  'POST',
    headers: {
      'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      model:           'gpt-4o-mini-tts',
      input:           cleanText,
      voice,
      response_format: 'mp3',
      instructions:    `${langNote}${toneNote} This is a social media marketing voiceover.`,
    }),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText)
    throw new Error(`OpenAI TTS failed (${response.status}): ${errText.slice(0, 300)}`)
  }

  const arrayBuffer = await response.arrayBuffer()
  const audioBuffer = Buffer.from(arrayBuffer)
  const chars       = cleanText.length

  return {
    audioBuffer,
    modelUsed:        'gpt-4o-mini-tts',
    providerUsed:     'openai',
    characterCount:   chars,
    estimatedCostEur: chars * 0.000015,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MINIMAX SPEECH-02-HD PROVIDER (FALLBACK) via fal.ai
// Speech Arena ELO #1 (1163). Strong ES + EN. Used as automatic fallback
// when ElevenLabs is unavailable, or as primary when configured.
// ─────────────────────────────────────────────────────────────────────────────

async function minimaxFalSynthesize(input: TTSSynthesisInput): Promise<TTSSynthesisResult> {
  const cleanText = stripAllMarkup(input.text)

  // MiniMax does not use voice IDs the same way as ElevenLabs.
  // voice_setting maps to a speed/emotion preset; we approximate from tone.
  const speedMap: Record<TTSSynthesisInput['tone'], number> = {
    energetic: 1.1, warm: 0.95, intimate: 0.85, authoritative: 0.90, neutral: 1.0,
  }

  let result: any
  try {
    result = await fal.subscribe('fal-ai/minimax/speech-02-hd', {
      input: {
        text:  cleanText,
        speed: speedMap[input.tone] ?? 1.0,
      } as any,
      pollInterval: 2000,
      timeout:      30000,
    })
  } catch (err: any) {
    throw new Error(`MiniMax Speech-02-HD via fal.ai failed: ${err.message}`)
  }

  const audioUrl = result?.data?.audio?.url || result?.audio?.url
  if (!audioUrl) throw new Error('MiniMax: no audio URL returned from fal.ai')

  const audioRes = await fetch(audioUrl)
  if (!audioRes.ok) throw new Error(`MiniMax: audio download failed (${audioRes.status})`)

  const audioBuffer = Buffer.from(await audioRes.arrayBuffer())
  const chars       = cleanText.length

  return {
    audioBuffer,
    modelUsed:        'minimax/speech-02-hd',
    providerUsed:     'minimax',
    characterCount:   chars,
    estimatedCostEur: chars * 0.0001,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// AZURE NEURAL TTS PROVIDER (CATALAN)
// Only engine with native ca-ES marketing voices. Used when language === 'ca'
// and AZURE_SPEECH_KEY is set. If not set, the route returns a manual flag.
// ─────────────────────────────────────────────────────────────────────────────

const AZURE_CA_VOICE = 'ca-ES-JoanaNeural'  // Catalan female
const AZURE_ES_VOICE = 'es-ES-ElviraNeural' // Spanish female fallback
const AZURE_EN_VOICE = 'en-US-JennyNeural'  // English female fallback

async function azureNeuralSynthesize(input: TTSSynthesisInput): Promise<TTSSynthesisResult> {
  const key    = process.env.AZURE_SPEECH_KEY
  const region = process.env.AZURE_SPEECH_REGION || 'eastus'
  if (!key) throw new Error('AZURE_SPEECH_KEY not set')

  const voice  = input.language === 'ca' ? AZURE_CA_VOICE
    : input.language === 'es' ? AZURE_ES_VOICE
    : AZURE_EN_VOICE

  // Rate/style via SSML prosody
  const rate = input.tone === 'energetic' ? 'medium' : input.tone === 'intimate' ? 'slow' : 'medium'
  const ssml  = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${input.language}-${input.language === 'ca' ? 'ES' : input.language === 'es' ? 'ES' : 'US'}">
  <voice name="${voice}">
    <prosody rate="${rate}">${input.text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</prosody>
  </voice>
</speak>`

  const response = await fetch(
    `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method:  'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type':              'application/ssml+xml',
        'X-Microsoft-OutputFormat':  'audio-24khz-160kbitrate-mono-mp3',
      },
      body: ssml,
    }
  )

  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText)
    throw new Error(`Azure Neural TTS failed (${response.status}): ${err.slice(0, 300)}`)
  }

  const audioBuffer = Buffer.from(await response.arrayBuffer())
  const chars       = input.text.length

  return {
    audioBuffer,
    modelUsed:        `azure/${voice}`,
    providerUsed:     'azure',
    characterCount:   chars,
    estimatedCostEur: chars * 0.000022,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC API — single entry point used by generate-voiceover/route.ts
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Synthesize a voiceover with the given provider.
 * Falls back automatically: elevenlabs → minimax, openai → minimax.
 * Throws only if ALL providers fail.
 */
export async function synthesizeVoiceover(
  provider: TTSProviderID,
  input: TTSSynthesisInput,
): Promise<TTSSynthesisResult> {
  try {
    switch (provider) {
      case 'elevenlabs': return await elevenLabsV3Synthesize(input)
      case 'openai':     return await openAITTSSynthesize(input)
      case 'minimax':    return await minimaxFalSynthesize(input)
      case 'azure':      return await azureNeuralSynthesize(input)
      default:           return await elevenLabsV3Synthesize(input)
    }
  } catch (primaryErr: any) {
    // Automatic fallback to MiniMax — always available via existing fal.ai key
    if (provider !== 'minimax') {
      console.warn(`[tts-providers] ${provider} failed, falling back to minimax:`, primaryErr.message)
      try {
        return await minimaxFalSynthesize(input)
      } catch (fallbackErr: any) {
        throw new Error(
          `All TTS providers failed — ${provider}: ${primaryErr.message} | minimax: ${fallbackErr.message}`
        )
      }
    }
    throw primaryErr
  }
}

/**
 * Determine if Catalan voiceover should be flagged for manual recording
 * rather than auto-generated. Returns true when Azure key is absent.
 */
export function requiresManualCatalanVoiceover(): boolean {
  return !process.env.AZURE_SPEECH_KEY
}
