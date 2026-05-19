// src/lib/providers/elevenlabs/elevenLabsSfxProvider.ts
//
// ElevenLabs Sound Effects direct API — foley, ambient SFX, UI sounds.
// Used for both test and production tiers (already very cheap ~€0.10–0.30/SFX).
//
import type { IAsyncProvider, AudioInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'

export class ElevenLabsSfxProvider implements IAsyncProvider<AudioInput> {
  readonly name = 'elevenlabs' as const
  readonly model = 'eleven_sfx_v1'

  async submit(input: AudioInput): Promise<ProviderJob> {
    const apiKey = process.env.ELEVENLABS_API_KEY
    if (!apiKey) throw new ProviderError('ELEVENLABS_API_KEY not set', 'elevenlabs', this.model)

    const description = input.text || input.mood || 'short sound effect'
    const duration    = input.duration_seconds || 3

    let audioBuffer: Buffer
    try {
      const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
        method:  'POST',
        headers: {
          'xi-api-key':   apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text:             description,
          duration_seconds: duration,
          output_format:    'mp3_44100_128',
          prompt_influence: 0.3,
        }),
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new ProviderError(`ElevenLabs SFX API error ${res.status}: ${errText.slice(0, 200)}`, 'elevenlabs', this.model, res.status)
      }
      audioBuffer = Buffer.from(await res.arrayBuffer())
    } catch (err: any) {
      if (err instanceof ProviderError) throw err
      throw new ProviderError(err.message || 'ElevenLabs SFX request failed', 'elevenlabs', this.model)
    }

    return {
      provider:  'elevenlabs',
      model:     this.model,
      request_id: `eleven-sfx-${Date.now()}`,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: 0.20,
      meta: { buffer: audioBuffer },
    }
  }

  async poll(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    const buffer = (job.meta as any)?.buffer
    if (!buffer) return { status: 'failed', error: 'No buffer in job meta' }
    return { status: 'completed', raw: buffer, latency_ms: Date.now() - new Date(job.submitted_at).getTime() }
  }

  async waitForResult(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    return this.poll(job)
  }
}
