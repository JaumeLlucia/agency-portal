/**
 * Model Router — single source of truth for AI model selection across the pipeline.
 * All generation endpoints import from here. n8n WF-00 mirrors this logic.
 *
 * Professional model tier only. All models are verified on fal.ai as of May 2026.
 */

export type TextModel = 'claude-opus-4-7' | 'claude-sonnet-4-6' | 'deepseek-chat'
export type ImageMode = 'text-to-image' | 'reference-composite' | 'reference-edit'
export type VideoMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'
export type AudioMode = 'voice-clone' | 'voice-design' | 'music' | 'sfx'

// Generation tier — controls model quality vs cost
export type RouteTier = 'production' | 'test'

// Language codes supported by the audio chain
export type Language = 'es' | 'en' | 'ca'

// Video purpose — maps to the right model family
export type VideoPurpose = 'broll' | 'spokesperson' | 'product_motion' | 'artistic'

export interface AudioChainEntry {
  provider: 'fal' | 'elevenlabs' | 'hedra'
  model: string
}

// ─────────────────────────────────────────────────────────────────────────────
// FAL.AI PROFESSIONAL MODEL REGISTRY
// ─────────────────────────────────────────────────────────────────────────────

export const FAL_IMAGE_MODELS = {
  // Default: 4K, character consistency, strong text rendering, fastest
  DEFAULT:         'fal-ai/nano-banana-pro',
  // Image editing: add logos, products, text into existing scene
  EDIT:            'fal-ai/nano-banana-pro/edit',
  // Multi-image compositing: combine reference images into one coherent scene
  KONTEXT:         'fal-ai/flux-pro/kontext',
  // Text-in-image: carousel headlines, signage, marketing copy
  TEXT_IN_IMAGE:   'fal-ai/ideogram/v3',
  // Ultra-photorealism: indistinguishable from real photography
  PHOTOREALISM:    'fal-ai/flux-2-pro',
  // Legacy fallbacks (kept for backward compat with existing items)
  FLUX_PRO:        'fal-ai/flux-pro',
  FLUX_SCHNELL:    'fal-ai/flux/schnell',
} as const

export const FAL_VIDEO_MODELS = {
  // ── Verified on fal.ai May 2026 (live endpoints confirmed by research) ───
  //
  // Tier 1 — Professional quality, least AI recognition
  // Google Veo 3.1: best cinematic output available, 9:16 confirmed, native audio
  VEO_3_T2V:         'fal-ai/veo3.1',                                      // $0.40/s w/audio
  VEO_3_T2V_FAST:    'fal-ai/veo3.1/fast',                                 // $0.15/s w/audio — test tier
  VEO_3_I2V:         'fal-ai/veo3.1/image-to-video',

  // Seedance 2.0: director camera control, 9:16 fully documented, native audio
  SEEDANCE_T2V:      'bytedance/seedance-2.0/text-to-video',               // $0.30/s w/audio
  SEEDANCE_T2V_FAST: 'bytedance/seedance-2.0/fast/text-to-video',         // $0.24/s w/audio

  // Kling v2.1 Master: proven working, high motion fluidity
  KLING_T2V_PRO:     'fal-ai/kling-video/v2.1/master/text-to-video',      // $1.40/5s

  // Kling v3 Pro: newest Kling, native audio
  KLING_T2V_V3:      'fal-ai/kling-video/v3/pro/text-to-video',           // $0.168/s w/audio
  KLING_I2V_PRO:     'fal-ai/kling-video/v3/pro/image-to-video',
  KLING_I2V_STD:     'fal-ai/kling-video/v3/standard/image-to-video',

  // Spokesperson lip-sync (HappyHorse)
  HAPPYHORSE_T2V:    'alibaba/happy-horse/text-to-video',
  HAPPYHORSE_REF:    'alibaba/happy-horse/reference-to-video',
  HEDRA_CHAR_3:      'fal-ai/hedra/character-3',

  // Test/pipeline-only — ultra cheap ($0.02/clip) for verifying the end-to-end flow
  LTX_T2V:           'fal-ai/ltx-video',
  LTX_I2V:           'fal-ai/ltx-video/image-to-video',
} as const

export const FAL_AUDIO_MODELS = {
  // Voice clone from 3-second reference sample — broadcast quality 48kHz
  VOICE_CLONE:          'fal-ai/lux-tts',
  // Custom voice persona from description — 10 languages
  VOICE_DESIGN:         'fal-ai/minimax/voice-design',
  // MiniMax Speech 02 HD — multilingual TTS, professional quality, no Catalan
  MINIMAX_SPEECH_HD:    'fal-ai/minimax/speech-02-hd',
  // Background music / jingles — full song generation (~€0.035/track)
  MUSIC:                'fal-ai/minimax-music',
} as const

// ─────────────────────────────────────────────────────────────────────────────
// ROUTING CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

// How a reference image should be used for a video shot
export type ReferenceMode = 'first-frame' | 'style-ref' | 'last-frame-chain'

export interface RoutingContext {
  content_type: string         // post | carousel | reel | story | video
  platform: string             // instagram | linkedin | tiktok | facebook
  client_tier: string          // starter | growth | pro
  has_brand_images: boolean
  brand_image_count?: number   // used to route Kontext vs Edit
  needs_text_overlay?: boolean // carousel headlines, signage — route to Ideogram
  is_photorealistic?: boolean  // product photography brief — route to FLUX.2
  needs_spokesperson?: boolean // human lip-sync video — route to HappyHorse
  has_image_source?: boolean   // product still → animate — route to LTX
  is_hero?: boolean
  // Multi-tier routing (Phase 1+)
  tier?: RouteTier             // 'production' | 'test' — controls model quality vs cost
  language?: Language          // 'es' | 'en' | 'ca' — audio chain language
  video_purpose?: VideoPurpose // 'broll' | 'spokesperson' | 'product_motion' | 'artistic'
  // Per-shot reference routing (reel continuity)
  has_reference?: boolean      // this specific shot has a brand reference image
  reference_mode?: ReferenceMode // how the reference should be used
}

export interface ImageRouteResult {
  model: string
  mode: ImageMode
  referenceStrength?: number   // for reference-composite/edit modes
  accepts_image_url: boolean   // whether fal.ai call should include image_url
}

export interface VideoRouteResult {
  model: string
  mode: VideoMode
}

export interface AudioRouteResult {
  model: string
  mode: AudioMode
}

// ─────────────────────────────────────────────────────────────────────────────
// TEXT MODEL ROUTING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Claude Opus 4.7 for complex/premium content.
 * Sonnet 4.6 for standard content.
 * Deepseek as cost-saving fallback for simple starter-tier Instagram posts.
 */
export function routeTextModel(ctx: RoutingContext, deepseekKeyAvailable: boolean): TextModel {
  const { content_type, platform, client_tier, is_hero } = ctx

  if (
    platform === 'linkedin' ||
    content_type === 'carousel' ||
    content_type === 'article' ||
    content_type === 'newsletter' ||
    is_hero
  ) {
    return 'claude-opus-4-7'
  }

  if (client_tier === 'pro' || client_tier === 'growth') {
    return 'claude-sonnet-4-6'
  }

  if (
    client_tier === 'starter' &&
    platform === 'instagram' &&
    content_type === 'post' &&
    deepseekKeyAvailable
  ) {
    return 'deepseek-chat'
  }

  return 'claude-sonnet-4-6'
}

// ─────────────────────────────────────────────────────────────────────────────
// IMAGE MODEL ROUTING
// Decision tree (in order of precedence):
//   1. Any brand/reference images → Nano Banana Edit (multi-image compositing)
//      image_urls[] array is always used so the model generates a FRESH scene
//      that blends brand elements in — never single-image-edit mode.
//   2. Text must be readable in image → Ideogram V3
//   3. Ultra-photorealism required → FLUX.2 Pro
//   4. Default → Nano Banana Pro (4K, fast, best overall)
// NOTE: Kontext (single-reference-edit) is NOT used for brand compositing.
//       It remains available via model_override only.
// ─────────────────────────────────────────────────────────────────────────────

export function routeImageModel(ctx: RoutingContext): ImageRouteResult {
  const {
    content_type,
    platform,
    client_tier,
    has_brand_images,
    brand_image_count = 0,
    needs_text_overlay = false,
    is_photorealistic = false,
  } = ctx

  // Text must be readable inside the image → Ideogram V3.
  // This takes priority over brand image compositing because Ideogram renders
  // specific text strings reliably and doesn't support image_url inputs anyway —
  // brand references would be lost regardless. The prompt should describe brand
  // elements textually when text rendering is required.
  if (needs_text_overlay) {
    return { model: FAL_IMAGE_MODELS.TEXT_IN_IMAGE, mode: 'text-to-image', accepts_image_url: false }
  }

  // Any brand images → Nano Banana Edit (multi-image compositing via image_urls array).
  // The /edit model in multi-image mode generates a brand-new scene that blends
  // reference elements (logo, product, interior) per the prompt's instructions.
  // It never treats any single reference as the base image to edit.
  if (has_brand_images) {
    return {
      model: FAL_IMAGE_MODELS.EDIT,
      mode: 'reference-composite',
      referenceStrength: 0.75,
      accepts_image_url: true,
    }
  }

  // Ultra-photorealism (product, food, lifestyle photography)
  if (is_photorealistic) {
    return { model: FAL_IMAGE_MODELS.PHOTOREALISM, mode: 'text-to-image', accepts_image_url: false }
  }

  // Default: Nano Banana Pro for all other cases
  return { model: FAL_IMAGE_MODELS.DEFAULT, mode: 'text-to-image', accepts_image_url: false }
}

// ─────────────────────────────────────────────────────────────────────────────
// VIDEO MODEL ROUTING
// Decision tree:
//   1. Has product image to animate → LTX Video 2.0 Pro (i2v)
//   2. Needs human speaking to camera → HappyHorse-1.0 (lip-sync)
//   3. Artistic brand film → Seedance 2.0 (multi-reference)
// ─────────────────────────────────────────────────────────────────────────────

export function routeVideoModel(ctx: RoutingContext): VideoRouteResult {
  const { has_image_source = false, needs_spokesperson = false, has_brand_images = false } = ctx

  if (has_image_source) {
    return { model: FAL_VIDEO_MODELS.LTX_I2V, mode: 'image-to-video' }
  }

  if (needs_spokesperson) {
    return {
      model: has_brand_images
        ? FAL_VIDEO_MODELS.HAPPYHORSE_REF
        : FAL_VIDEO_MODELS.HAPPYHORSE_T2V,
      mode: has_brand_images ? 'reference-to-video' : 'text-to-video',
    }
  }

  // Artistic brand film — Seedance 2.0 (no dedicated ref endpoint, T2V with brand prompt)
  return {
    model: FAL_VIDEO_MODELS.SEEDANCE_T2V,
    mode:  'text-to-video',
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// AUDIO MODEL ROUTING
// ─────────────────────────────────────────────────────────────────────────────

export function routeAudioModel(has_voice_reference: boolean): AudioRouteResult {
  if (has_voice_reference) {
    return { model: FAL_AUDIO_MODELS.VOICE_CLONE, mode: 'voice-clone' }
  }
  return { model: FAL_AUDIO_MODELS.VOICE_DESIGN, mode: 'voice-design' }
}

// ─────────────────────────────────────────────────────────────────────────────
// MULTI-TIER MODEL CHAINS
// These return an ordered list of provider+model to attempt in sequence.
// The caller tries the first, falls back on failure to the next, and so on.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Audio (voiceover) chain per tier × language.
 *
 * Catalan always pins ElevenLabs v3 first — MiniMax and most others have no CA
 * support. Test tier uses MiniMax first (€0.10/1k) for ES/EN to avoid spend
 * during pipeline iteration.
 */
export function audioModelChain(
  ctx: Pick<RoutingContext, 'tier' | 'language'>
): AudioChainEntry[] {
  const { tier = 'production', language = 'es' } = ctx

  // Catalan: ElevenLabs only regardless of tier (MiniMax has no ca support)
  if (language === 'ca') {
    return [
      { provider: 'elevenlabs', model: 'eleven_v3' },
      { provider: 'elevenlabs', model: 'eleven_multilingual_v2' },
    ]
  }

  if (tier === 'test') {
    return [
      { provider: 'fal',        model: FAL_AUDIO_MODELS.MINIMAX_SPEECH_HD },
      { provider: 'elevenlabs', model: 'eleven_multilingual_v2' },
    ]
  }

  // Production: ElevenLabs v3 (expressive audio tags) → MiniMax HD → ElevenLabs v2
  return [
    { provider: 'elevenlabs', model: 'eleven_v3' },
    { provider: 'fal',        model: FAL_AUDIO_MODELS.MINIMAX_SPEECH_HD },
    { provider: 'elevenlabs', model: 'eleven_multilingual_v2' },
  ]
}

/**
 * Video model chain per purpose × tier × reference mode.
 *
 * Per-shot context: each shot in a reel can have its own chain based on whether
 * it has a brand reference image and how it should be used.
 *
 * Key routing decisions:
 * - 'style-ref'       → Seedance ref-to-video (multi-image aesthetic anchor)
 * - 'first-frame'     → Veo 3.1 i2v (highest quality i2v)
 * - 'last-frame-chain'→ Kling 3.0 Pro i2v (best motion fluidity from still)
 * - No reference      → Veo 3.1 T2V (generate_audio:false, voiceover owns track)
 * - spokesperson      → Hedra primary (best lip-sync, cheapest at €0.05/s)
 * - product_motion    → Kling 3.0 Pro i2v → Veo 3.1 i2v
 */
export function videoModelChain(
  ctx: Pick<RoutingContext, 'tier' | 'video_purpose' | 'has_brand_images' | 'has_image_source' | 'has_reference' | 'reference_mode'>
): string[] {
  const {
    tier = 'production',
    video_purpose = 'broll',
    has_image_source = false,
    has_reference = false,
    reference_mode,
  } = ctx

  // ── Test tier ──────────────────────────────────────────────────────────────
  if (tier === 'test') {
    // Spokesperson: Hedra works the same both tiers (best quality at lowest cost)
    if (video_purpose === 'spokesperson') {
      return [FAL_VIDEO_MODELS.HEDRA_CHAR_3, FAL_VIDEO_MODELS.HAPPYHORSE_T2V]
    }

    if (video_purpose === 'product_motion') {
      return has_image_source
        ? [FAL_VIDEO_MODELS.KLING_I2V_STD, FAL_VIDEO_MODELS.LTX_I2V]
        : [FAL_VIDEO_MODELS.VEO_3_T2V_FAST, FAL_VIDEO_MODELS.LTX_T2V]
    }

    // B-roll + artistic test: prefer Veo 3.1 Fast (fast + cheap), then Kling
    if (has_reference) {
      if (reference_mode === 'style-ref') {
        return [FAL_VIDEO_MODELS.SEEDANCE_T2V_FAST, FAL_VIDEO_MODELS.KLING_I2V_STD, FAL_VIDEO_MODELS.LTX_T2V]
      }
      // first-frame or last-frame-chain
      return [FAL_VIDEO_MODELS.KLING_I2V_STD, FAL_VIDEO_MODELS.VEO_3_T2V_FAST, FAL_VIDEO_MODELS.LTX_T2V]
    }
    return [FAL_VIDEO_MODELS.VEO_3_T2V_FAST, FAL_VIDEO_MODELS.KLING_T2V_PRO, FAL_VIDEO_MODELS.LTX_T2V]
  }

  // ── Production tier ────────────────────────────────────────────────────────

  // Spokesperson: Hedra Character-3 primary (best lip-sync, €0.05/s vs HappyHorse €0.16/s)
  if (video_purpose === 'spokesperson') {
    return [
      FAL_VIDEO_MODELS.HEDRA_CHAR_3,
      FAL_VIDEO_MODELS.HAPPYHORSE_T2V,
      FAL_VIDEO_MODELS.KLING_T2V_V3,
    ]
  }

  // Product motion: animate a product still
  if (video_purpose === 'product_motion') {
    return has_image_source
      ? [FAL_VIDEO_MODELS.KLING_I2V_PRO, FAL_VIDEO_MODELS.VEO_3_I2V, FAL_VIDEO_MODELS.LTX_I2V]
      : [FAL_VIDEO_MODELS.VEO_3_T2V,     FAL_VIDEO_MODELS.SEEDANCE_T2V]
  }

  // B-roll + artistic: reference-conditioned first, T2V as last resort
  if (has_reference) {
    if (reference_mode === 'style-ref') {
      // Multi-reference style anchor (Seedance ref-to-video) — most coherent
      return [FAL_VIDEO_MODELS.SEEDANCE_T2V, FAL_VIDEO_MODELS.KLING_I2V_PRO, FAL_VIDEO_MODELS.VEO_3_T2V]
    }
    if (reference_mode === 'first-frame') {
      // Cover image as starting frame — Veo i2v is highest quality
      return [FAL_VIDEO_MODELS.VEO_3_I2V, FAL_VIDEO_MODELS.KLING_I2V_PRO, FAL_VIDEO_MODELS.SEEDANCE_T2V]
    }
    if (reference_mode === 'last-frame-chain') {
      // Continue from previous clip's last frame — Kling has best motion fluidity
      return [FAL_VIDEO_MODELS.KLING_I2V_PRO, FAL_VIDEO_MODELS.VEO_3_I2V, FAL_VIDEO_MODELS.SEEDANCE_T2V]
    }
  }

  // No reference: pure T2V — Veo 3.1 is best cinematic quality (1080p, no AI look)
  return [
    FAL_VIDEO_MODELS.VEO_3_T2V,
    FAL_VIDEO_MODELS.SEEDANCE_T2V,
    FAL_VIDEO_MODELS.KLING_T2V_V3,
  ]
}

/**
 * Estimate cost for the first model in a video chain × duration.
 * Used by the UI to preview generation cost before kicking off.
 */
export function estimateChainVideoCost(chain: string[], durationSeconds: number): number {
  if (chain.length === 0) return 0
  return estimateVideoCost(chain[0], durationSeconds)
}

// ─────────────────────────────────────────────────────────────────────────────
// ASPECT RATIO HELPERS — model-specific format strings
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Nano Banana Pro, FLUX Kontext, FLUX.2 use "W:H" ratio strings
 */
export function toStandardAspectRatio(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    instagram_post:      '1:1',
    instagram_story:     '9:16',
    instagram_reel:      '9:16',
    instagram_carousel:  '1:1',
    tiktok_post:         '9:16',
    tiktok_reel:         '9:16',
    tiktok_video:        '9:16',
    linkedin_post:       '16:9',
    linkedin_article:    '16:9',
    facebook_post:       '16:9',
    default:             '1:1',
  }
  return map[key] || map.default
}

/**
 * Ideogram V3 uses "ASPECT_W_H" format strings
 */
export function toIdeogramAspectRatio(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    instagram_post:     'ASPECT_1_1',
    instagram_story:    'ASPECT_9_16',
    instagram_reel:     'ASPECT_9_16',
    instagram_carousel: 'ASPECT_1_1',
    tiktok_post:        'ASPECT_9_16',
    tiktok_reel:        'ASPECT_9_16',
    linkedin_post:      'ASPECT_16_9',
    facebook_post:      'ASPECT_16_9',
    default:            'ASPECT_1_1',
  }
  return map[key] || map.default
}

/**
 * Legacy FLUX image_size strings (kept for any old FLUX endpoints)
 */
export function toLegacyFluxImageSize(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    instagram_post:     'square_hd',
    instagram_story:    'portrait_16_9',
    instagram_reel:     'portrait_16_9',
    instagram_carousel: 'square_hd',
    tiktok_post:        'portrait_16_9',
    tiktok_video:       'portrait_16_9',
    linkedin_post:      'landscape_4_3',
    facebook_post:      'landscape_4_3',
    default:            'square_hd',
  }
  return map[key] || map.default
}

// ─────────────────────────────────────────────────────────────────────────────
// QUALITY PARAM — legacy compat
// ─────────────────────────────────────────────────────────────────────────────

export function tierToQuality(tier: string): 'pro' | 'schnell' {
  return tier === 'starter' ? 'schnell' : 'pro'
}

// ─────────────────────────────────────────────────────────────────────────────
// COST ESTIMATION
// ─────────────────────────────────────────────────────────────────────────────

const IMAGE_COSTS_EUR: Record<string, number> = {
  // Professional tier
  'fal-ai/nano-banana-pro':      0.08,  // ~$0.08 at 1K, 4K generation
  'fal-ai/nano-banana-pro/edit': 0.10,  // editing premium
  'fal-ai/flux-pro/kontext':     0.04,  // $0.04/image
  'fal-ai/ideogram/v3':          0.09,  // QUALITY tier pricing
  'fal-ai/flux-2-pro':           0.06,  // ~$0.03/megapixel
  // Legacy
  'fal-ai/flux-pro/v1.1':        0.08,
  'fal-ai/flux-pro':             0.05,
  'fal-ai/flux/schnell':         0.003,
  'fal-ai/flux/dev/image-to-image': 0.025,
}

const VIDEO_COSTS_EUR_PER_SEC: Record<string, number> = {
  // Veo 3.1 (verified May 2026, fal.ai)
  'fal-ai/veo3.1':                                    0.40,  // w/audio 1080p
  'fal-ai/veo3.1/fast':                               0.15,  // w/audio 1080p
  'fal-ai/veo3.1/image-to-video':                     0.40,
  // Seedance 2.0 (verified, bytedance)
  'bytedance/seedance-2.0/text-to-video':             0.30,  // w/audio 720p
  'bytedance/seedance-2.0/fast/text-to-video':        0.24,  // w/audio 720p
  // Kling (verified)
  'fal-ai/kling-video/v2.1/master/text-to-video':     0.28,  // $1.40/5s
  'fal-ai/kling-video/v3/pro/text-to-video':          0.17,  // $0.168/s
  'fal-ai/kling-video/v3/pro/image-to-video':         0.17,
  'fal-ai/kling-video/v3/standard/image-to-video':    0.10,
  // Spokesperson
  'alibaba/happy-horse/text-to-video':                0.16,
  'alibaba/happy-horse/reference-to-video':           0.16,
  'fal-ai/hedra/character-3':                         0.05,
  // Pipeline-test only
  'fal-ai/ltx-video':                                 0.004, // $0.02/video flat
  'fal-ai/ltx-video/image-to-video':                  0.004,
}

const TEXT_COSTS_EUR_PER_1M: Record<TextModel, { input: number; output: number }> = {
  'claude-opus-4-7':   { input: 15, output: 75 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'deepseek-chat':     { input: 0.14, output: 0.28 },
}

export function estimateImageCost(model: string): number {
  return IMAGE_COSTS_EUR[model] ?? 0.07
}

export function estimateVideoCost(model: string, durationSeconds: number): number {
  const rate = VIDEO_COSTS_EUR_PER_SEC[model] ?? 0.30
  return rate * durationSeconds
}

export function estimateTextCost(model: TextModel, inputTokens: number, outputTokens: number): number {
  const rates = TEXT_COSTS_EUR_PER_1M[model]
  if (!rates) return 0
  return (inputTokens * rates.input + outputTokens * rates.output) / 1_000_000
}

// Legacy estimateCost shim — generate/route.ts still calls this
export function estimateCost(model: 'claude' | 'deepseek', inputTokens: number, outputTokens: number): number {
  if (model === 'deepseek') {
    return (inputTokens * 0.14 + outputTokens * 0.28) / 1_000_000
  }
  return (inputTokens * 3 + outputTokens * 15) / 1_000_000
}
