// src/lib/providers/hedra/hedraDirectProvider.ts
//
// Hedra Character-3 — photo + audio → talking avatar video.
// Stub implementation for Phase 2. The fal.ai Hedra wrapper is preferred
// (model: 'fal-ai/hedra/character-3') and served via FalVideoProvider.
//
// This direct provider is a fallback when the fal wrapper lags Hedra features
// (e.g., live avatar API, multi-speaker, custom lip-sync models).
//
// To activate: set HEDRA_API_KEY in env + update registry.ts to include this
// provider in the spokesperson chain after FalVideoProvider(HEDRA_CHAR_3).
//
import type { IAsyncProvider, VideoInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'

export class HedraDirectProvider implements IAsyncProvider<VideoInput> {
  readonly name = 'hedra' as const
  readonly model = 'hedra-character-3-direct'

  async submit(input: VideoInput): Promise<ProviderJob> {
    const apiKey = process.env.HEDRA_API_KEY
    if (!apiKey) {
      throw new ProviderError('HEDRA_API_KEY not set — Hedra direct provider unavailable', 'hedra', this.model)
    }

    // Hedra Character-3 API: POST /v1/characters
    // Required: image_url + audio_url, optional: aspect_ratio
    if (!input.image_url) {
      throw new ProviderError('Hedra Character-3 requires image_url (reference photo of speaker)', 'hedra', this.model)
    }
    if (!input.audio_url) {
      throw new ProviderError('Hedra Character-3 requires audio_url (voiceover MP3)', 'hedra', this.model)
    }

    let jobId: string
    try {
      const res = await fetch('https://api.hedra.com/v1/characters', {
        method:  'POST',
        headers: {
          'X-API-Key':    apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageUrl:       input.image_url,
          audioUrl:       input.audio_url,
          aspectRatio:    input.aspect_ratio === '16:9' ? 'landscape' : 'portrait',
        }),
      })

      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new ProviderError(`Hedra API ${res.status}: ${errText.slice(0, 300)}`, 'hedra', this.model, res.status)
      }

      const data = await res.json()
      jobId = data?.jobId || data?.id || ''
      if (!jobId) throw new ProviderError('Hedra returned no job ID', 'hedra', this.model)

    } catch (err: any) {
      if (err instanceof ProviderError) throw err
      throw new ProviderError(err.message || 'Hedra request failed', 'hedra', this.model)
    }

    return {
      provider:  'hedra',
      model:     this.model,
      request_id: jobId,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: input.duration_seconds * 0.05,
    }
  }

  async poll(job: ProviderJob): Promise<ProviderResult> {
    const apiKey = process.env.HEDRA_API_KEY
    if (!apiKey) return { status: 'failed', error: 'HEDRA_API_KEY not set' }

    try {
      const res = await fetch(`https://api.hedra.com/v1/characters/${job.request_id}`, {
        headers: { 'X-API-Key': apiKey },
      })
      if (!res.ok) return { status: 'pending' }

      const data = await res.json()
      const status: string = data?.status || ''

      if (status === 'completed' || status === 'succeeded') {
        return {
          status:     'completed',
          url:        data?.videoUrl || data?.url || '',
          raw:        data,
          latency_ms: Date.now() - new Date(job.submitted_at).getTime(),
        }
      }
      if (status === 'failed' || status === 'error') {
        return { status: 'failed', error: data?.error || 'Hedra job failed' }
      }
      return { status: 'pending' }
    } catch {
      return { status: 'pending' }
    }
  }

  async waitForResult(job: ProviderJob, timeoutMs = 300_000): Promise<ProviderResult> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const result = await this.poll(job)
      if (result.status !== 'pending') return result
      await new Promise(r => setTimeout(r, 5000))
    }
    return { status: 'failed', error: 'Hedra timeout' }
  }
}
