/**
 * Video Provider Abstraction
 *
 * Unified submit/poll interface over fal.ai, Hedra, Runway, and Higgsfield.
 * All video generation routes import from here.
 *
 * Provider selection is made by routeReelGeneration() in model-router.ts.
 * Each provider implements:
 *   submit(input)  → { requestId, provider }
 *   getStatus(requestId, model) → { status, videoUrl?, error? }
 *
 * Unconfigured specialist providers (no API key) fall back to the fal.ai
 * equivalent for the same archetype and log a warning.
 */

import { fal } from '@fal-ai/client'
import type { VideoProviderID, VideoMode } from './model-router'

fal.config({ credentials: process.env.FAL_API_KEY! })

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

export interface VideoSubmitInput {
  prompt:            string
  model:             string
  provider:          VideoProviderID
  mode:              VideoMode
  aspectRatio:       string           // '9:16' | '16:9' | '1:1'
  durationSeconds:   number           // per clip
  imageUrl?:         string           // for image-to-video modes
  referenceImageUrl?: string          // for reference-to-video (Seedance)
  audioEnabled?:     boolean          // Veo: turn OFF since we supply voiceover
  negativePrompt?:   string
}

export interface VideoSubmitResult {
  requestId: string
  provider:  VideoProviderID
  model:     string
}

export type VideoJobStatus =
  | { status: 'processing'; progress?: number }
  | { status: 'completed';  videoUrl: string }
  | { status: 'failed';     error: string }

// ─────────────────────────────────────────────────────────────────────────────
// FAL.AI PROVIDER (primary)
// Handles all fal.ai models: Veo, Kling, Seedance, Hailuo, Luma, Pika, LTX,
// HappyHorse, Wan. All use fal.queue.submit() + fal.queue.status() pattern.
// ─────────────────────────────────────────────────────────────────────────────

async function falSubmit(input: VideoSubmitInput): Promise<VideoSubmitResult> {
  const falInput: Record<string, any> = {
    prompt:        input.prompt,
    aspect_ratio:  input.aspectRatio,
    duration:      String(input.durationSeconds),
  }

  // Veo 3: turn audio off — we supply our own ElevenLabs voiceover
  if (input.model.startsWith('fal-ai/veo3')) {
    falInput.generate_audio = false
  }

  // Reference-to-video modes (Seedance, HappyHorse ref)
  if (input.mode === 'reference-to-video' && input.referenceImageUrl) {
    falInput.reference_image_url = input.referenceImageUrl
  }

  // Image-to-video modes (Kling i2v, LTX i2v)
  if (input.mode === 'image-to-video' && input.imageUrl) {
    falInput.image_url    = input.imageUrl
    delete falInput.aspect_ratio // inferred from source image
  }

  if (input.negativePrompt) {
    falInput.negative_prompt = input.negativePrompt
  }

  const result = await fal.queue.submit(input.model as any, { input: falInput }) as { request_id: string }
  return { requestId: result.request_id, provider: 'fal', model: input.model }
}

async function falGetStatus(requestId: string, model: string): Promise<VideoJobStatus> {
  let queueStatus: any
  try {
    queueStatus = await fal.queue.status(model as any, { requestId, logs: false }) as any
  } catch (err: any) {
    return { status: 'processing' }
  }

  if (queueStatus.status === 'IN_QUEUE' || queueStatus.status === 'IN_PROGRESS') {
    return { status: 'processing' }
  }
  if (queueStatus.status === 'FAILED' || queueStatus.status === 'CANCELLED') {
    return { status: 'failed', error: queueStatus.error || 'fal.ai reported failure' }
  }

  // COMPLETED
  try {
    const result   = await fal.queue.result(model as any, { requestId }) as any
    const videoUrl = result?.video?.url || result?.videos?.[0]?.url
    if (!videoUrl) return { status: 'failed', error: 'No video URL in fal.ai result' }
    return { status: 'completed', videoUrl }
  } catch (err: any) {
    return { status: 'failed', error: `fal.ai result fetch failed: ${err.message}` }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HEDRA PROVIDER (archetype A — talking head)
// Direct Hedra Character 3 API. Requires HEDRA_API_KEY.
// Falls back to HappyHorse on fal.ai if key not set.
// API reference: https://api.hedra.com/v1 (GA Feb 2026)
// ─────────────────────────────────────────────────────────────────────────────

const HEDRA_API_BASE = 'https://mercury.dev.dream-ai.com/api/v1'

async function hedraSubmit(input: VideoSubmitInput): Promise<VideoSubmitResult> {
  const key = process.env.HEDRA_API_KEY
  if (!key) {
    console.warn('[video-providers] HEDRA_API_KEY not set — falling back to HappyHorse on fal.ai')
    return falSubmit({ ...input, model: 'alibaba/happy-horse/text-to-video', provider: 'fal' })
  }

  // Hedra requires audio_url (our generated voiceover) + avatar_image_url (brand face)
  // avatar_image_url comes from input.imageUrl (brand face reference)
  const body: Record<string, any> = {
    aspect_ratio: input.aspectRatio === '9:16' ? 'portrait' : input.aspectRatio === '16:9' ? 'landscape' : 'square',
    resolution:   '720p',
    text_prompt:  input.prompt,
  }

  if (input.imageUrl) {
    body.avatar_image_url = input.imageUrl
    body.audio_source     = 'tts'    // will use Hedra's own TTS for audio_url placeholder
  }

  const response = await fetch(`${HEDRA_API_BASE}/characters`, {
    method:  'POST',
    headers: {
      'X-API-Key':    key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText)
    throw new Error(`Hedra API failed (${response.status}): ${err.slice(0, 300)}`)
  }

  const data = await response.json()
  const jobId = data?.jobId || data?.id || data?.job_id
  if (!jobId) throw new Error(`Hedra: no job ID in response: ${JSON.stringify(data).slice(0, 200)}`)

  return { requestId: jobId, provider: 'hedra', model: 'hedra/character-3' }
}

async function hedraGetStatus(requestId: string): Promise<VideoJobStatus> {
  const key = process.env.HEDRA_API_KEY
  if (!key) return { status: 'failed', error: 'HEDRA_API_KEY not set' }

  const response = await fetch(`${HEDRA_API_BASE}/characters/${requestId}`, {
    headers: { 'X-API-Key': key },
  })

  if (!response.ok) return { status: 'processing' }

  const data   = await response.json()
  const status = (data?.status || '').toLowerCase()

  if (status === 'processing' || status === 'pending' || status === 'queued') {
    return { status: 'processing', progress: data?.progress }
  }
  if (status === 'failed' || status === 'error') {
    return { status: 'failed', error: data?.error || 'Hedra generation failed' }
  }
  if (status === 'completed' || status === 'done') {
    const videoUrl = data?.url || data?.video_url || data?.result_url
    if (!videoUrl) return { status: 'failed', error: 'Hedra: no video URL in completed job' }
    return { status: 'completed', videoUrl }
  }

  return { status: 'processing' }
}

// ─────────────────────────────────────────────────────────────────────────────
// RUNWAY PROVIDER (archetype D — explainer + Aleph edits)
// Runway Gen-4 Turbo via direct Runway API. Requires RUNWAY_API_KEY.
// Falls back to Pika 2.2 on fal.ai if key not set.
// API reference: https://docs.dev.runwayml.com
// ─────────────────────────────────────────────────────────────────────────────

const RUNWAY_API_BASE = 'https://api.dev.runwayml.com/v1'

async function runwaySubmit(input: VideoSubmitInput): Promise<VideoSubmitResult> {
  const key = process.env.RUNWAY_API_KEY
  if (!key) {
    console.warn('[video-providers] RUNWAY_API_KEY not set — falling back to Pika 2.2 on fal.ai')
    return falSubmit({ ...input, model: 'fal-ai/pika/v2.2/text-to-video', provider: 'fal' })
  }

  // Runway Gen-4 Turbo: 5s or 10s clips
  const body = {
    taskType: 'gen4_turbo',
    internal: false,
    options:  {
      name:            `agency-reel-${Date.now()}`,
      seconds:         Math.min(input.durationSeconds, 10),
      text_prompt:     input.prompt,
      seed:            null,
      exploreMode:     false,
      watermark:       false,
      enhance_prompt:  false,
      resolution:      input.aspectRatio === '9:16' ? '720:1280' : '1280:720',
    },
  }

  const response = await fetch(`${RUNWAY_API_BASE}/tasks`, {
    method:  'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type':  'application/json',
      'X-Runway-Version': '2024-11-06',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText)
    throw new Error(`Runway API failed (${response.status}): ${err.slice(0, 300)}`)
  }

  const data = await response.json()
  const taskId = data?.id || data?.task_id
  if (!taskId) throw new Error(`Runway: no task ID in response: ${JSON.stringify(data).slice(0, 200)}`)

  return { requestId: taskId, provider: 'runway', model: 'runway/gen4-turbo' }
}

async function runwayGetStatus(requestId: string): Promise<VideoJobStatus> {
  const key = process.env.RUNWAY_API_KEY
  if (!key) return { status: 'failed', error: 'RUNWAY_API_KEY not set' }

  const response = await fetch(`${RUNWAY_API_BASE}/tasks/${requestId}`, {
    headers: {
      'Authorization': `Bearer ${key}`,
      'X-Runway-Version': '2024-11-06',
    },
  })

  if (!response.ok) return { status: 'processing' }

  const data   = await response.json()
  const status = (data?.status || '').toLowerCase()

  if (status === 'throttled' || status === 'pending' || status === 'running') {
    return { status: 'processing', progress: data?.progressRatio ? Math.round(data.progressRatio * 100) : undefined }
  }
  if (status === 'failed') {
    return { status: 'failed', error: data?.failure || data?.failureCode || 'Runway generation failed' }
  }
  if (status === 'succeeded') {
    const videoUrl = data?.artifacts?.[0]?.url || data?.url
    if (!videoUrl) return { status: 'failed', error: 'Runway: no video URL in succeeded task' }
    return { status: 'completed', videoUrl }
  }

  return { status: 'processing' }
}

// ─────────────────────────────────────────────────────────────────────────────
// HIGGSFIELD PROVIDER (archetype B — DoP cinematic camera moves)
// Higgsfield DoP via WaveSpeed API. Requires WAVESPEED_API_KEY.
// Falls back to Seedance 2.0 on fal.ai if key not set.
// API reference: https://api.wavespeed.ai (Higgsfield DoP i2v)
// ─────────────────────────────────────────────────────────────────────────────

const WAVESPEED_API_BASE = 'https://api.wavespeed.ai/api/v3'

async function higgsfieldSubmit(input: VideoSubmitInput): Promise<VideoSubmitResult> {
  const key = process.env.WAVESPEED_API_KEY || process.env.HIGGSFIELD_API_KEY
  if (!key || !input.imageUrl) {
    console.warn('[video-providers] WAVESPEED_API_KEY not set or no image — falling back to Seedance 2.0 on fal.ai')
    return falSubmit({
      ...input,
      model:    input.referenceImageUrl ? 'bytedance/seedance-2.0/reference-to-video' : 'bytedance/seedance-2.0/text-to-video',
      provider: 'fal',
    })
  }

  // Higgsfield DoP: image-to-video with camera motion control
  const response = await fetch(`${WAVESPEED_API_BASE}/higgsfield/dop`, {
    method:  'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      prompt:        input.prompt,
      image:         input.imageUrl,
      camera_motion: 'dolly_out',  // cinematic default — operator can override later
      num_frames:    80,           // ~5s at 16fps
    }),
  })

  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText)
    throw new Error(`Higgsfield/WaveSpeed API failed (${response.status}): ${err.slice(0, 300)}`)
  }

  const data = await response.json()
  // WaveSpeed returns { id } or { request_id }
  const jobId = data?.id || data?.request_id || data?.task_id
  if (!jobId) throw new Error(`Higgsfield: no job ID: ${JSON.stringify(data).slice(0, 200)}`)

  return { requestId: jobId, provider: 'higgsfield', model: 'higgsfield/dop' }
}

async function higgsfieldGetStatus(requestId: string): Promise<VideoJobStatus> {
  const key = process.env.WAVESPEED_API_KEY || process.env.HIGGSFIELD_API_KEY
  if (!key) return { status: 'failed', error: 'WAVESPEED_API_KEY not set' }

  const response = await fetch(`${WAVESPEED_API_BASE}/results/${requestId}`, {
    headers: { 'Authorization': `Bearer ${key}` },
  })

  if (!response.ok) return { status: 'processing' }

  const data   = await response.json()
  const status = (data?.status || '').toLowerCase()

  if (status === 'completed' || status === 'succeeded') {
    const videoUrl = data?.outputs?.[0] || data?.url || data?.video_url
    if (!videoUrl) return { status: 'failed', error: 'Higgsfield: no video URL in result' }
    return { status: 'completed', videoUrl }
  }
  if (status === 'failed' || status === 'error') {
    return { status: 'failed', error: data?.error || 'Higgsfield generation failed' }
  }

  return { status: 'processing', progress: data?.progress }
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────────────────────

/** Submit a video generation job. Returns requestId + provider for later polling. */
export async function submitVideoJob(input: VideoSubmitInput): Promise<VideoSubmitResult> {
  switch (input.provider) {
    case 'hedra':      return hedraSubmit(input)
    case 'runway':     return runwaySubmit(input)
    case 'higgsfield': return higgsfieldSubmit(input)
    case 'fal':
    default:           return falSubmit(input)
  }
}

/** Poll status of a previously submitted job. */
export async function getVideoJobStatus(
  provider: VideoProviderID,
  requestId: string,
  model:     string,
): Promise<VideoJobStatus> {
  switch (provider) {
    case 'hedra':      return hedraGetStatus(requestId)
    case 'runway':     return runwayGetStatus(requestId)
    case 'higgsfield': return higgsfieldGetStatus(requestId)
    case 'fal':
    default:           return falGetStatus(requestId, model)
  }
}

/** Check which specialist providers are configured in this deployment. */
export function getConfiguredProviders(): {
  hedra:      boolean
  runway:     boolean
  higgsfield: boolean
} {
  return {
    hedra:      Boolean(process.env.HEDRA_API_KEY),
    runway:     Boolean(process.env.RUNWAY_API_KEY),
    higgsfield: Boolean(process.env.WAVESPEED_API_KEY || process.env.HIGGSFIELD_API_KEY),
  }
}
