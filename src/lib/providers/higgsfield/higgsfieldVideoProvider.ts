// src/lib/providers/higgsfield/higgsfieldVideoProvider.ts
//
// Higgsfield video provider stub (Phase 3).
//
// Higgsfield is a video generation platform (similar to fal.ai) that hosts
// multiple models including cinematic, lip-sync, and avatar generation.
// It does NOT have a public REST API separate from its web UI as of May 2026,
// but their API is in early access. This stub implements the IAsyncProvider
// interface so it can be wired into the chain once the key is available.
//
// Activation:
//   1. Request early access at higgsfield.ai
//   2. Set HIGGSFIELD_API_KEY in Vercel + n8n env
//   3. Add HIGGSFIELD_BROLL entry to FAL_VIDEO_MODELS (or a HIGGSFIELD_MODELS registry)
//   4. Add `{ provider: 'higgsfield', model: ... }` entries to videoModelChain in model-router.ts
//   5. Update createVideoProvider in src/lib/providers/index.ts to route 'higgsfield' here
//
import type { IAsyncProvider, VideoInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'

const HIGGSFIELD_API_BASE = 'https://api.higgsfield.ai/v1'

export class HiggsfieldVideoProvider implements IAsyncProvider<VideoInput> {
  readonly name = 'higgsfield' as const
  readonly model: string

  constructor(model: string) {
    this.model = model
  }

  async submit(input: VideoInput): Promise<ProviderJob> {
    const apiKey = process.env.HIGGSFIELD_API_KEY
    if (!apiKey) {
      throw new ProviderError(
        'HIGGSFIELD_API_KEY not set — Higgsfield provider unavailable. Set the key in Vercel env to activate.',
        'higgsfield', this.model
      )
    }

    let jobId: string
    try {
      const res = await fetch(`${HIGGSFIELD_API_BASE}/generate`, {
        method:  'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type':  'application/json',
        },
        body: JSON.stringify({
          model:        this.model,
          prompt:       input.prompt,
          aspect_ratio: input.aspect_ratio,
          duration:     input.duration_seconds,
          image_url:    input.image_url,
        }),
      })

      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        throw new ProviderError(`Higgsfield API ${res.status}: ${errText.slice(0, 300)}`, 'higgsfield', this.model, res.status)
      }

      const data = await res.json()
      jobId = data?.id || data?.job_id || ''
      if (!jobId) throw new ProviderError('Higgsfield returned no job ID', 'higgsfield', this.model)

    } catch (err: any) {
      if (err instanceof ProviderError) throw err
      throw new ProviderError(err.message || 'Higgsfield submit failed', 'higgsfield', this.model)
    }

    return {
      provider:  'higgsfield',
      model:     this.model,
      request_id: jobId,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: input.duration_seconds * 0.20,
    }
  }

  async poll(job: ProviderJob): Promise<ProviderResult> {
    const apiKey = process.env.HIGGSFIELD_API_KEY
    if (!apiKey) return { status: 'failed', error: 'HIGGSFIELD_API_KEY not set' }

    try {
      const res = await fetch(`${HIGGSFIELD_API_BASE}/jobs/${job.request_id}`, {
        headers: { 'Authorization': `Bearer ${apiKey}` },
      })
      if (!res.ok) return { status: 'pending' }

      const data = await res.json()
      const status: string = data?.status || ''

      if (status === 'completed' || status === 'succeeded') {
        return {
          status: 'completed',
          url:    data?.output?.url || data?.video_url || '',
          raw:    data,
          latency_ms: Date.now() - new Date(job.submitted_at).getTime(),
        }
      }
      if (status === 'failed') return { status: 'failed', error: data?.error || 'Higgsfield job failed' }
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
    return { status: 'failed', error: 'Higgsfield timeout' }
  }
}
