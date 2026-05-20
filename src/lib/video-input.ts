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

export function buildVideoInput(
  model: string,
  prompt: string,
  aspectRatio: string,
  durationSeconds: number,
  extras: { imageUrl?: string; referenceImageUrl?: string } = {}
): Record<string, unknown> {
  const clampedDuration = Math.min(Math.max(durationSeconds, 3), 8)
  const safePrompt = truncateForModel(model, prompt)

  if (model.startsWith('fal-ai/veo3')) {
    return {
      prompt:         sanitizeForVeo(safePrompt),
      aspect_ratio:   aspectRatio,
      resolution:     '1080p',
      duration:       toVeoDuration(clampedDuration),
      generate_audio: true,
      ...(extras.imageUrl ? { image_url: extras.imageUrl } : {}),
    }
  }

  if (model.startsWith('bytedance/seedance')) {
    return {
      prompt:         safePrompt,
      aspect_ratio:   aspectRatio,
      resolution:     '720p',
      duration:       clampedDuration,
      generate_audio: true,
    }
  }

  if (model.includes('kling-video')) {
    const base: Record<string, unknown> = {
      prompt:          safePrompt,
      aspect_ratio:    aspectRatio,
      duration:        String(Math.min(Math.max(durationSeconds, 3), 10)),
      negative_prompt: 'blur, distort, low quality, watermark, text overlay, generic stock footage, AI artifact',
    }
    if (extras.imageUrl) base.image_url = extras.imageUrl
    return base
  }

  if (model.includes('happy-horse')) {
    return {
      prompt:       safePrompt,
      aspect_ratio: aspectRatio,
      duration:     String(durationSeconds),
      ...(extras.referenceImageUrl ? { reference_image_url: extras.referenceImageUrl } : {}),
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
