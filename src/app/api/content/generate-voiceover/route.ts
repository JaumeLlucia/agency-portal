// src/app/api/content/generate-voiceover/route.ts
//
// Provider-aware voiceover generation endpoint.
// Routing is demand-based: language + quality_tier determine the engine.
//
//   PRO  (default): ElevenLabs v3 — best ES+EN+voice clone, audio tags rendered
//   TEST:           OpenAI gpt-4o-mini-tts — $0.015/min, fast, no cloning
//   FALLBACK:       MiniMax Speech-02-HD via fal.ai (auto, not operator-selectable)
//   CATALAN:        Azure Neural ca-ES (if AZURE_SPEECH_KEY set) or manual flag
//
// All providers go through synthesizeVoiceover() in src/lib/tts-providers.ts.
//
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { synthesizeVoiceover, requiresManualCatalanVoiceover } from '@/lib/tts-providers'
import type { TTSSynthesisInput } from '@/lib/tts-providers'
import { TTS_PROVIDERS, type TTSProviderID } from '@/lib/model-router'

// ElevenLabs streaming + MiniMax download can take 15-30s for long scripts.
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

// Default voice IDs for ElevenLabs — used when no brand preferred_voice_id set
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // George — confident, neutral

const ALLOWED_TONES = ['energetic', 'warm', 'intimate', 'authoritative', 'neutral'] as const
type Tone = typeof ALLOWED_TONES[number]

const ALLOWED_PROVIDERS: TTSProviderID[] = [
  TTS_PROVIDERS.ELEVENLABS, TTS_PROVIDERS.OPENAI, TTS_PROVIDERS.MINIMAX, TTS_PROVIDERS.AZURE,
]

// Language detection — Catalan-specific markers
function detectLanguage(text: string): string {
  const catalanWords = /\b(però|perquè|això|també|aquí|quan|amb|dels|les|molt|tots|podem|volem|tenim|avui|ahir|demà|mercat|cuina|taula|pagès|sabor|verdura|feina|portes|casa|ametller|botifarra|mongetes|escalivada)\b/i
  const spanishWords = /\b(pero|porque|esto|también|cuando|con|los|muy|todos|podemos|queremos|tenemos|hoy|ayer|mañana|mercado|cocina|mesa|agricultor|trabajo)\b/i
  const catScore = (text.match(catalanWords) || []).length
  const esScore  = (text.match(spanishWords) || []).length
  if (catScore > esScore && catScore >= 2) return 'ca'
  if (esScore >= 2) return 'es'
  return 'en'
}

export async function POST(req: NextRequest) {
  const body = await req.json()

  const client_id           = String(body.client_id    || '').trim().slice(0, 36)
  const item_id             = String(body.item_id      || '').trim().slice(0, 36)
  const rawVoiceover        = String(body.voiceover    || '').trim().slice(0, 5000)
  const requested_voice_id  = String(body.voice_id     || '').trim().slice(0, 100)
  const language            = String(body.language     || detectLanguage(rawVoiceover)).trim().slice(0, 5)
  const tone: Tone          = ALLOWED_TONES.includes(body.tone) ? body.tone : 'energetic'
  const quality_tier        = body.quality_tier === 'test' ? 'test' : 'pro'

  if (!client_id || !item_id || !rawVoiceover) {
    return NextResponse.json(
      { error: 'client_id, item_id, and voiceover are required' },
      { status: 400 }
    )
  }

  // Catalan: flag for manual recording unless Azure key is configured
  if (language === 'ca' && requiresManualCatalanVoiceover()) {
    return NextResponse.json({
      requires_manual_voiceover: true,
      language_detected: 'ca',
      message: 'Catalan voiceover requires manual recording. Upload an MP3 using the upload button, or configure AZURE_SPEECH_KEY for automated ca-ES generation.',
    }, { status: 200 })
  }

  // Resolve provider from quality_tier (Catalan with Azure key uses azure)
  let provider: TTSProviderID
  if (language === 'ca') {
    provider = 'azure'
  } else if (quality_tier === 'test') {
    provider = 'openai'
  } else if (ALLOWED_PROVIDERS.includes(body.tts_provider)) {
    provider = body.tts_provider  // explicit override (e.g. operator forces minimax)
  } else {
    provider = 'elevenlabs'
  }

  const supabase = await getSupabase()

  // Brand-aware voice fallback for ElevenLabs
  let voice_id = requested_voice_id || DEFAULT_VOICE_ID
  if (provider === 'elevenlabs' && !requested_voice_id) {
    const { data: brand } = await supabase
      .from('brand_profiles')
      .select('preferred_voice_id, preferred_tts_provider')
      .eq('client_id', client_id)
      .single()
    if (brand?.preferred_voice_id) voice_id = String(brand.preferred_voice_id).slice(0, 100)
    // Brand-level provider override
    if (brand?.preferred_tts_provider && ALLOWED_PROVIDERS.includes(brand.preferred_tts_provider)) {
      // Only override if no explicit quality_tier or tts_provider was passed
      if (!body.quality_tier && !body.tts_provider) {
        provider = brand.preferred_tts_provider as TTSProviderID
      }
    }
  }

  const input: TTSSynthesisInput = {
    text:     rawVoiceover,
    voiceId:  voice_id,
    tone,
    language,
  }

  let result: Awaited<ReturnType<typeof synthesizeVoiceover>>
  try {
    result = await synthesizeVoiceover(provider, input)
  } catch (err: any) {
    console.error('[generate-voiceover] All providers failed', { provider, err: err.message })
    return NextResponse.json(
      { error: `Voiceover generation failed: ${err.message}` },
      { status: 500 }
    )
  }

  // Upload to Supabase Storage
  const filename = `${client_id}/${item_id}-voiceover.mp3`
  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, result.audioBuffer, { contentType: 'audio/mpeg', upsert: true })

  if (uploadError) {
    return NextResponse.json(
      { error: `Storage upload failed: ${uploadError.message}` },
      { status: 500 }
    )
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)

  // Persist voiceover_url + quality_tier to content_items
  await supabase
    .from('content_items')
    .update({
      voiceover_url: pub.publicUrl,
      quality_tier,
      updated_at:    new Date().toISOString(),
    })
    .eq('id', item_id)

  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      item_id,
      job_type:    'voiceover',
      model:       `${result.modelUsed}/${language}/${tone}`,
      provider:    result.providerUsed,
      cost_eur:    result.estimatedCostEur,
      status:      'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    voiceover_url:      pub.publicUrl,
    language_detected:  language,
    tone_used:          tone,
    voice_id_used:      voice_id,
    model_used:         result.modelUsed,
    provider_used:      result.providerUsed,
    quality_tier,
    estimated_cost_eur: result.estimatedCostEur,
    voiceover_text:     rawVoiceover,
  })
}
