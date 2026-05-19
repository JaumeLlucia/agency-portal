// src/lib/providers/elevenlabs/elevenLabsAudioProvider.ts
//
// ElevenLabs TTS provider — covers eleven_v3 (expressive audio tags) and
// eleven_multilingual_v2 (stable fallback). v3 renders inline performance
// directives like [excited] and **emphasis** as real performance.
//
import { ElevenLabsClient } from 'elevenlabs'
import type { IAsyncProvider, AudioInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'

const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // George — neutral, confident

function stripV3Markup(text: string): string {
  return text
    .replace(/\[(excited|energetic|happy|smiling|warm|soft|gentle|intimate|serious|authoritative|confident|matter-of-fact|curious|surprised|playful|sarcastic|whispers?|whispered|sighs?|laughs?|laughing|chuckles?|gasps?|shouts?|cheers?|pause|fast|slow)\]/gi, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function getVoiceSettings(tone?: string) {
  switch (tone) {
    case 'energetic':      return { stability: 0.30, similarity_boost: 0.75, style: 0.55, use_speaker_boost: true }
    case 'warm':           return { stability: 0.50, similarity_boost: 0.80, style: 0.30, use_speaker_boost: true }
    case 'intimate':       return { stability: 0.65, similarity_boost: 0.80, style: 0.20, use_speaker_boost: true }
    case 'authoritative':
    default:               return { stability: 0.55, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true }
  }
}

export class ElevenLabsAudioProvider implements IAsyncProvider<AudioInput> {
  readonly name = 'elevenlabs' as const
  readonly model: string

  constructor(model: 'eleven_v3' | 'eleven_multilingual_v2') {
    this.model = model
  }

  async submit(input: AudioInput): Promise<ProviderJob> {
    const isV2 = this.model === 'eleven_multilingual_v2'
    const textToSend = isV2 ? stripV3Markup(input.text) : input.text
    const voice_id   = input.voice_id || DEFAULT_VOICE_ID
    const settings   = getVoiceSettings(input.tone)

    const elevenlabs = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY! })
    let audioBuffer: Buffer

    try {
      const audioStream = await elevenlabs.textToSpeech.convert(voice_id, {
        text:           textToSend,
        model_id:       this.model,
        voice_settings: settings,
        output_format:  'mp3_44100_192',
      } as any)

      const chunks: Buffer[] = []
      for await (const chunk of audioStream) chunks.push(Buffer.from(chunk))
      audioBuffer = Buffer.concat(chunks)
    } catch (err: any) {
      const status  = err?.statusCode ?? err?.status ?? null
      const detail  = (typeof err?.body === 'string' && err.body) || err?.message || 'unknown'
      throw new ProviderError(`ElevenLabs ${this.model} failed: ${detail}`, 'elevenlabs', this.model, status)
    }

    const chars = input.text.length
    return {
      provider:  'elevenlabs',
      model:     this.model,
      request_id: `eleven-sync-${Date.now()}`,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: (chars / 1000) * 0.05,
      meta: { buffer: audioBuffer },
    }
  }

  // ElevenLabs is synchronous — buffer is available immediately in meta
  async poll(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    const buffer = (job.meta as any)?.buffer
    if (!buffer) return { status: 'failed', error: 'No audio buffer in job meta' }
    return {
      status:     'completed',
      raw:        buffer,
      latency_ms: Date.now() - new Date(job.submitted_at).getTime(),
    }
  }

  async waitForResult(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    return this.poll(job)
  }
}
