// src/lib/providers/elevenlabs/elevenLabsMusicProvider.ts
//
// ElevenLabs Music direct API — licensed Merlin + Kobalt catalog.
// Used for production-tier background music in client reels.
// Cleanest commercial-use stance for an agency charging clients.
//
import type { IAsyncProvider, AudioInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'

export class ElevenLabsMusicProvider implements IAsyncProvider<AudioInput> {
  readonly name = 'elevenlabs' as const
  readonly model = 'eleven_music_v1'

  async submit(input: AudioInput): Promise<ProviderJob> {
    const apiKey = process.env.ELEVENLABS_API_KEY
    if (!apiKey) throw new ProviderError('ELEVENLABS_API_KEY not set', 'elevenlabs', this.model)

    const prompt   = input.mood || `${input.tone || 'energetic'} upbeat marketing background music, no lyrics`
    const duration = input.duration_seconds || 30

    let audioBuffer: Buffer
    try {
      const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
        method:  'POST',
        headers: {
          'xi-api-key':   apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text:             prompt,
          duration_seconds: duration,
          output_format:    'mp3_44100_128',
        }),
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new ProviderError(`ElevenLabs Music API error ${res.status}: ${errText.slice(0, 200)}`, 'elevenlabs', this.model, res.status)
      }
      audioBuffer = Buffer.from(await res.arrayBuffer())
    } catch (err: any) {
      if (err instanceof ProviderError) throw err
      throw new ProviderError(err.message || 'ElevenLabs Music request failed', 'elevenlabs', this.model)
    }

    return {
      provider:  'elevenlabs',
      model:     this.model,
      request_id: `eleven-music-${Date.now()}`,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: (duration / 60) * 0.80, // ~$0.80/min
      meta: { buffer: audioBuffer },
    }
  }

  async poll(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    const buffer = (job.meta as any)?.buffer
    if (!buffer) return { status: 'failed', error: 'No audio buffer in job meta' }
    return { status: 'completed', raw: buffer, latency_ms: Date.now() - new Date(job.submitted_at).getTime() }
  }

  async waitForResult(job: ProviderJob<{ buffer: Buffer }>): Promise<ProviderResult> {
    return this.poll(job)
  }
}
