// src/lib/video-input.ts
//
// Shared video input builder used by both generate-video/route.ts and
// generate-video/status/route.ts. Extracted here so the status route can
// re-submit a shot to the next model in the fallback chain when Veo 3.1
// rejects content asynchronously (reports COMPLETED but fal.queue.result()
// returns 422 Unprocessable Entity).

// Veo 3.1 only accepts specific duration strings: '4s', '6s', '8s'.
export function toVeoDuration(seconds: number): '4s' | '6s' | '8s' {
  if (seconds <= 4) return '4s'
  if (seconds <= 6) return '6s'
  return '8s'
}

// Prompt character limits per model family.
export const PROMPT_MAX: Record<string, number> = {
  veo:      700,   // fal-ai/veo3.1 — conservative to reduce content-safety triggers
  seedance: 1800,
  kling:    1800,
  ltx:      1000,
  default:  1500,
}

// Words that trigger Veo 3.1's safety filter in benign food/lifestyle contexts.
const VEO_TRIGGER_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bsteam explosion\b/gi, 'steam burst'],
  [/\bexplosions?\b/gi,     'burst'],
  [/\bvisceral\b/gi,        'intense'],
  [/\bextreme close-up\b/gi,'tight close-up'],
]

export function sanitizeForVeo(prompt: string): string {
  let safe = prompt
  for (const [pattern, replacement] of VEO_TRIGGER_REPLACEMENTS) {
    safe = safe.replace(pattern, replacement)
  }
  return safe
}

export function truncateForModel(model: string, prompt: string): string {
  const limit =
    model.startsWith('fal-ai/veo3')       ? PROMPT_MAX.veo :
    model.startsWith('bytedance/seedance') ? PROMPT_MAX.seedance :
    model.includes('kling-video')          ? PROMPT_MAX.kling :
    model.includes('ltx-video')            ? PROMPT_MAX.ltx :
    PROMPT_MAX.default
  return prompt.slice(0, limit)
}

export interface VideoInputExtras {
  imageUrl?: string          // single image for i2v (first-frame or last-frame-chain)
  referenceImageUrls?: string[] // multiple refs for Seedance ref-to-video style anchor
  referenceImageUrl?: string // HappyHorse legacy field
  generateAudio?: boolean    // default false for b-roll; true for spokesperson only
}

export function buildVideoInput(
  model: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  extras: VideoInputExtras = {}
): Record<string, unknown> {
  const clampedDuration = Math.min(Math.max(durationSeconds, 3), 8)
  const safePrompt = truncateForModel(model, prompt)
  // Only generate AI audio for spokesperson clips (Hedra/HappyHorse drive lip-sync).
  // B-roll clips must be silent — voiceover owns the audio track in the final mix.
  const generateAudio = extras.generateAudio ?? false

  if (model.startsWith('fal-ai/veo3')) {
    return {
      prompt:         sanitizeForVeo(safePrompt),
      aspect_ratio:   aspectRatio,
      resolution:     '1080p',
      duration:       toVeoDuration(clampedDuration),
      generate_audio: generateAudio,
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  if (model.startsWith('bytedance/seedance')) {
    const base: Record<string, unknown> = {
      prompt:         safePrompt,
      aspect_ratio:   aspectRatio,
      resolution:     '720p',
      duration:       clampedDuration,
      generate_audio: generateAudio,
      negative_prompt: 'low quality, blurry, distorted faces, watermark, text overlay, stock footage look, AI artifact',
    }
    // Seedance reference-to-video: pass array of reference image URLs as style anchor
    if (extras.referenceImageUrls && extras.referenceImageUrls.length > 0) {
      base.reference_images = extras.referenceImageUrls.slice(0, 3)
    }
    if (extras.imageUrl) base.image_url = extras.imageUrl
    return base
  }

  if (model.includes('kling-video')) {
    const base: Record<string, unknown> = {
      prompt:          safePrompt,
      aspect_ratio:    aspectRatio,
      duration:        String(Math.min(Math.max(durationSeconds, 3), 10)),
      negative_prompt: 'low quality, blurry, distorted faces, watermark, text overlay, stock footage look, AI artifact',
    }
    if (extras.imageUrl) base.image_url = extras.imageUrl
    return base
  }

  if (model.includes('hedra')) {
    // Hedra Character-3: spokesperson lip-sync — always generates audio
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     String(durationSeconds),
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  if (model.includes('happy-horse')) {
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     String(durationSeconds),
      ...(extras.referenceImageUrl ? { reference_image_url: extras.referenceImageUrl } : {}),
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  if (model.includes('ltx-video')) {
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     durationSeconds,
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  return { prompt: safePrompt, aspect_ratio: aspectRatio, duration: durationSeconds }
}
