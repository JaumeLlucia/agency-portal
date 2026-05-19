// src/lib/providers/fal/falAudioProvider.ts
//
// fal.ai audio provider — covers MiniMax Speech 02 HD (voiceover) and
// MiniMax Music 2.5 (background music) via fal.subscribe.
//
import { fal } from '@fal-ai/client'
import type { IAsyncProvider, AudioInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'
import { FAL_AUDIO_MODELS } from '@/lib/model-router'

fal.config({ credentials: process.env.FAL_API_KEY! })

// Strip ElevenLabs v3-specific markup since MiniMax reads them literally
function stripV3Markup(text: string): string {
  return text
    .replace(/\[(excited|energetic|happy|smiling|warm|soft|gentle|intimate|serious|authoritative|confident|matter-of-fact|curious|surprised|playful|sarcastic|whispers?|whispered|sighs?|laughs?|laughing|chuckles?|gasps?|shouts?|cheers?|pause|fast|slow)\]/gi, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

export class FalAudioProvider implements IAsyncProvider<AudioInput> {
  readonly name = 'fal' as const
  readonly model: string

  constructor(model: string) {
    this.model = model
  }

  async submit(input: AudioInput): Promise<ProviderJob> {
    const isMusic   = this.model === FAL_AUDIO_MODELS.MUSIC
    const isSpeech  = this.model === FAL_AUDIO_MODELS.MINIMAX_SPEECH_HD

    let audioUrl: string

    if (isSpeech) {
      const cleanText = stripV3Markup(input.text)
      let result: any
      try {
        result = await fal.subscribe(this.model as any, {
          input: {
            text:          cleanText,
            voice_id:      'default',
            language_code: input.language === 'ca' ? 'es' : input.language,
            speed:         input.tone === 'energetic' ? 1.1 : input.tone === 'intimate' ? 0.9 : 1.0,
            output_format: 'mp3',
          },
        })
      } catch (err: any) {
        throw new ProviderError(err.message || 'MiniMax speech failed', 'fal', this.model)
      }
      audioUrl = (result as any)?.data?.audio?.url || (result as any)?.audio?.url || ''
      if (!audioUrl) throw new ProviderError('MiniMax returned no audio URL', 'fal', this.model)

    } else if (isMusic) {
      let result: any
      try {
        result = await fal.subscribe(this.model as any, {
          input: {
            prompt:   input.mood || `${input.tone || 'energetic'} marketing background music`,
            duration: input.duration_seconds || 30,
          },
        })
      } catch (err: any) {
        throw new ProviderError(err.message || 'MiniMax music failed', 'fal', this.model)
      }
      audioUrl = (result as any)?.data?.audio?.url || (result as any)?.audio?.url || ''
      if (!audioUrl) throw new ProviderError('MiniMax music returned no audio URL', 'fal', this.model)

    } else {
      throw new ProviderError(`Unsupported fal audio model: ${this.model}`, 'fal', this.model)
    }

    const chars = input.text.length
    const costEur = isSpeech ? (chars / 1000) * 0.10 : 0.035

    return {
      provider:  'fal',
      model:     this.model,
      request_id: `fal-sync-${Date.now()}`,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: costEur,
      meta: { audio_url: audioUrl },
    }
  }

  // fal.subscribe is synchronous — result is in meta.audio_url from submit
  async poll(job: ProviderJob<{ audio_url: string }>): Promise<ProviderResult> {
    const url = (job.meta as any)?.audio_url
    if (!url) return { status: 'failed', error: 'No audio URL in job meta' }
    return {
      status:     'completed',
      url,
      latency_ms: Date.now() - new Date(job.submitted_at).getTime(),
    }
  }

  async waitForResult(job: ProviderJob<{ audio_url: string }>): Promise<ProviderResult> {
    return this.poll(job)
  }
}
