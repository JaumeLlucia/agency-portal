// src/lib/providers/fal/falVideoProvider.ts
//
// Generic fal.ai video provider wrapper.
// Implements IAsyncProvider<VideoInput> using fal.queue.submit / fal.queue.status.
// The same class handles any fal.ai video model by passing the model ID at construction.
//
import { fal } from '@fal-ai/client'
import type { IAsyncProvider, VideoInput, ProviderJob, ProviderResult } from '../types'
import { ProviderError } from '../types'
import { estimateVideoCost } from '@/lib/model-router'

fal.config({ credentials: process.env.FAL_API_KEY! })

export class FalVideoProvider implements IAsyncProvider<VideoInput> {
  readonly name = 'fal' as const
  readonly model: string

  constructor(model: string) {
    this.model = model
  }

  async submit(input: VideoInput): Promise<ProviderJob> {
    const falInput: Record<string, any> = {
      prompt:       input.prompt,
      aspect_ratio: input.aspect_ratio,
      duration:     String(input.duration_seconds),
    }

    if (input.image_url && (
      this.model.includes('image-to-video') ||
      input.purpose === 'product_motion' ||
      input.purpose === 'spokesperson'
    )) {
      falInput.image_url = input.image_url
      delete falInput.aspect_ratio
    }

    if (input.reference_image_urls?.length && this.model.includes('reference')) {
      falInput.reference_image_url = input.reference_image_urls[0]
    }

    if (input.audio_url && this.model.includes('hedra')) {
      falInput.audio_url = input.audio_url
    }

    if (input.negative_prompt) {
      falInput.negative_prompt = input.negative_prompt
    }

    let request_id: string
    try {
      const result = await fal.queue.submit(this.model as any, { input: falInput }) as { request_id: string }
      request_id = result.request_id
    } catch (err: any) {
      throw new ProviderError(err.message || 'fal queue submit failed', 'fal', this.model)
    }

    return {
      provider:  'fal',
      model:     this.model,
      request_id,
      submitted_at: new Date().toISOString(),
      estimated_cost_eur: estimateVideoCost(this.model, input.duration_seconds),
    }
  }

  async poll(job: ProviderJob): Promise<ProviderResult> {
    try {
      const status = await fal.queue.status(job.model as any, {
        requestId: job.request_id,
        logs: false,
      }) as any

      if (status?.status === 'COMPLETED') {
        const resultData = await fal.queue.result(job.model as any, {
          requestId: job.request_id,
        }) as any
        const videoUrl: string =
          resultData?.data?.video?.url ||
          resultData?.video?.url ||
          resultData?.data?.video_url ||
          ''
        return {
          status:     'completed',
          url:        videoUrl,
          raw:        resultData,
          latency_ms: Date.now() - new Date(job.submitted_at).getTime(),
        }
      }

      if (status?.status === 'FAILED') {
        return { status: 'failed', error: status?.error || 'fal job failed' }
      }

      return { status: 'pending' }
    } catch (err: any) {
      return { status: 'pending' } // transient status errors treated as pending
    }
  }

  async waitForResult(job: ProviderJob, timeoutMs = 300_000): Promise<ProviderResult> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const result = await this.poll(job)
      if (result.status !== 'pending') return result
      await new Promise(r => setTimeout(r, 5000))
    }
    return { status: 'failed', error: 'Timeout waiting for fal video result' }
  }
}
