// src/lib/providers/types.ts
//
// Shared interfaces for the multi-provider generation abstraction layer.
// Every concrete provider (fal, elevenlabs, hedra, higgsfield) implements
// IAsyncProvider<Input, Output>. Routes consume providers via the registry,
// never by importing provider SDKs directly.
//

export type ProviderName = 'fal' | 'elevenlabs' | 'hedra' | 'higgsfield'
export type ProviderTask = 'voiceover' | 'video' | 'music' | 'sfx' | 'image'

export interface ProviderJob<Meta = unknown> {
  provider:        ProviderName
  model:           string
  request_id:      string
  submitted_at:    string
  estimated_cost_eur: number
  meta?:           Meta
}

export interface ProviderResult<Raw = unknown> {
  status:      'pending' | 'completed' | 'failed'
  url?:        string     // final asset URL when completed
  raw?:        Raw
  latency_ms?: number
  error?:      string
}

export interface VideoInput {
  prompt:                string
  purpose:               'broll' | 'spokesperson' | 'product_motion' | 'artistic'
  tier:                  'production' | 'test'
  duration_seconds:      number
  aspect_ratio:          '9:16' | '16:9' | '1:1'
  image_url?:            string        // for i2v and spokesperson (reference frame)
  reference_image_urls?: string[]      // additional brand reference images
  audio_url?:            string        // for lip-sync providers
  negative_prompt?:      string
}

export interface AudioInput {
  text:                  string
  purpose:               'voiceover' | 'music' | 'sfx'
  tier:                  'production' | 'test'
  language:              'es' | 'en' | 'ca'
  voice_id?:             string
  tone?:                 'energetic' | 'warm' | 'intimate' | 'authoritative'
  reference_audio_url?:  string
  mood?:                 string        // for music generation
  duration_seconds?:     number        // for music / sfx
}

export interface IAsyncProvider<Input = unknown, Output = unknown> {
  readonly name: ProviderName
  readonly model: string

  submit(input: Input): Promise<ProviderJob<Output>>
  poll(job: ProviderJob<Output>): Promise<ProviderResult<Output>>
  // Convenience: poll until done or timeout
  waitForResult(job: ProviderJob<Output>, timeoutMs?: number): Promise<ProviderResult<Output>>
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: ProviderName,
    public readonly model: string,
    public readonly statusCode?: number | null,
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}
