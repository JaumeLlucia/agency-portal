/**
 * Model Router — single source of truth for AI model selection across the pipeline.
 * All generation endpoints import from here. n8n WF-00 mirrors this logic.
 *
 * Professional model tier only. All models are verified on fal.ai as of May 2026.
 */

export type TextModel = 'claude-opus-4-7' | 'claude-sonnet-4-6' | 'deepseek-chat'
export type ImageMode = 'text-to-image' | 'reference-composite' | 'reference-edit'
export type VideoMode = 'text-to-video' | 'image-to-video' | 'reference-to-video'
export type AudioMode = 'voice-clone' | 'voice-design' | 'music'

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
  // ── Archetype A: Talking head / lip-sync ─────────────────────────────────
  HAPPYHORSE_T2V:  'alibaba/happy-horse/text-to-video',
  HAPPYHORSE_REF:  'alibaba/happy-horse/reference-to-video',

  // ── Archetype B: Product showcase / cinematic still→motion ───────────────
  // Seedance 2.0: multi-reference-image cinematic, best product brand films
  SEEDANCE_T2V:    'bytedance/seedance-2.0/text-to-video',
  SEEDANCE_REF:    'bytedance/seedance-2.0/reference-to-video',
  SEEDANCE_FAST:   'bytedance/seedance-2.0/fast/text-to-video',
  // Kling 2.6 Pro: reliable i2v product animation (~€0.37/5s)
  KLING_26_I2V:    'fal-ai/kling-video/v2.6/pro/image-to-video',

  // ── Archetype C: Lifestyle brand film + voiceover (default) ──────────────
  // Veo 3.1: Google's gold standard, native audio OFF (we supply voiceover)
  VEO3:            'fal-ai/veo3',
  VEO3_FAST:       'fal-ai/veo3/fast',
  // Wan 2.7: strong cinematic quality, fast queue, good cost-quality for TEST
  WAN_27:          'fal-ai/wan/v2.7',
  // Luma Ray Flash 2: 720p, cheapest viable quality for test/iteration
  LUMA_RAY2:       'fal-ai/luma-dream-machine/ray-2',
  LUMA_RAY2_FLASH: 'fal-ai/luma-dream-machine/ray-2-flash',

  // ── Archetype D: Explainer / motion graphics ─────────────────────────────
  PIKA_22:         'fal-ai/pika/v2.2/text-to-video',

  // ── Archetype E: Quick-cut social ad (multi-shot) ────────────────────────
  HAILUO_02:       'fal-ai/minimax/hailuo-02/pro/text-to-video',

  // ── Product image → animated 4K showcase ────────────────────────────────
  LTX_I2V:        'fal-ai/ltx-2/image-to-video',
  LTX_T2V:        'fal-ai/ltx-2/text-to-video',

  // ── Legacy Kling (backward compat) ───────────────────────────────────────
  KLING_I2V_STD:  'fal-ai/kling-video/v3/standard/image-to-video',
  KLING_I2V_PRO:  'fal-ai/kling-video/v3/pro/image-to-video',
  KLING_T2V_STD:  'fal-ai/kling-video/v2.5-turbo/pro/text-to-video',
  KLING_T2V_PRO:  'fal-ai/kling-video/v2.1/master/text-to-video',
} as const

export const FAL_AUDIO_MODELS = {
  // Voice clone from 3-second reference sample — broadcast quality 48kHz
  VOICE_CLONE:     'fal-ai/lux-tts',
  // Custom voice persona from description — 10 languages
  VOICE_DESIGN:    'fal-ai/minimax/voice-design',
  // MiniMax Speech-02-HD — top of Speech Arena (ELO 1163), strong ES + EN
  MINIMAX_HD:      'fal-ai/minimax/speech-02-hd',
  // Background music / jingles — full song generation
  MUSIC:           'fal-ai/minimax-music',
} as const

// TTS provider identifiers used across the pipeline
export const TTS_PROVIDERS = {
  ELEVENLABS: 'elevenlabs',   // PRO: eleven_v3, voice clone, best ES+EN prosody
  OPENAI:     'openai',       // TEST: gpt-4o-mini-tts, $0.015/min, no cloning
  MINIMAX:    'minimax',      // FALLBACK: fal-ai/minimax/speech-02-hd, strong ES+EN
  AZURE:      'azure',        // CATALAN ONLY: ca-ES native neural voice
} as const
export type TTSProviderID = typeof TTS_PROVIDERS[keyof typeof TTS_PROVIDERS]

// Video provider identifiers
export const VIDEO_PROVIDERS = {
  FAL:        'fal',          // primary — all fal.ai models
  HEDRA:      'hedra',        // specialist — archetype A talking head (direct API)
  RUNWAY:     'runway',       // specialist — archetype D explainer (direct API)
  HIGGSFIELD: 'higgsfield',   // specialist — archetype B DoP camera moves (WaveSpeed)
} as const
export type VideoProviderID = typeof VIDEO_PROVIDERS[keyof typeof VIDEO_PROVIDERS]

// ─────────────────────────────────────────────────────────────────────────────
// ROUTING CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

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
//   1. 2+ reference/brand images → Kontext (composite)
//   2. 1 brand image + edit mode → Nano Banana Edit (logo/product placement)
//   3. Text must be readable in image → Ideogram V3
//   4. Ultra-photorealism required → FLUX.2 Pro
//   5. Default → Nano Banana Pro (4K, fast, best overall)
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

  // Multiple reference images → Kontext compositing (supports brand image as style anchor)
  if (has_brand_images && brand_image_count >= 2 && (client_tier === 'growth' || client_tier === 'pro')) {
    return {
      model: FAL_IMAGE_MODELS.KONTEXT,
      mode: 'reference-composite',
      referenceStrength: 0.75,
      accepts_image_url: true,
    }
  }

  // Single brand image → Nano Banana Edit (seamless element placement)
  if (has_brand_images && brand_image_count === 1 && (client_tier === 'growth' || client_tier === 'pro')) {
    return {
      model: FAL_IMAGE_MODELS.EDIT,
      mode: 'reference-edit',
      referenceStrength: 0.7,
      accepts_image_url: true,
    }
  }

  // Text must be readable inside the image → Ideogram V3
  if (needs_text_overlay) {
    return { model: FAL_IMAGE_MODELS.TEXT_IN_IMAGE, mode: 'text-to-image', accepts_image_url: false }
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

  // Artistic brand film — use Seedance with reference images when available
  return {
    model: has_brand_images
      ? FAL_VIDEO_MODELS.SEEDANCE_REF
      : FAL_VIDEO_MODELS.SEEDANCE_T2V,
    mode: has_brand_images ? 'reference-to-video' : 'text-to-video',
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
    instagram_story:    'portrait_4_3',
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
  'alibaba/happy-horse/text-to-video':          0.15,
  'alibaba/happy-horse/reference-to-video':     0.15,
  'bytedance/seedance-2.0/text-to-video':       0.25,
  'bytedance/seedance-2.0/reference-to-video':  0.28,
  'bytedance/seedance-2.0/fast/text-to-video':  0.22,
  'fal-ai/veo3':                                0.37,
  'fal-ai/veo3/fast':                           0.09,
  'fal-ai/wan/v2.7':                            0.07,
  'fal-ai/luma-dream-machine/ray-2':            0.09,
  'fal-ai/luma-dream-machine/ray-2-flash':      0.06,
  'fal-ai/pika/v2.2/text-to-video':            0.06,
  'fal-ai/minimax/hailuo-02/pro/text-to-video': 0.07,
  'fal-ai/kling-video/v2.6/pro/image-to-video': 0.07,
  'fal-ai/ltx-2/image-to-video':               0.06,
  'fal-ai/ltx-2/text-to-video':                0.06,
  'fal-ai/kling-video/v3/standard/image-to-video': 0.35,
  'fal-ai/kling-video/v3/pro/image-to-video':      1.40,
  'hedra/character-3':                          0.05,
  'runway/gen4-turbo':                          0.045,
  'higgsfield/dop':                             0.06,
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

// ─────────────────────────────────────────────────────────────────────────────
// REEL ARCHETYPE SYSTEM
// Five demand-based archetypes determine which video + TTS model pair is used,
// mirroring the image routing logic where content type drives model selection.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A — Talking head / lip-sync: founder or brand persona speaking to camera
 * B — Product showcase: static image/product animated into cinematic clip
 * C — Lifestyle brand film: B-roll with voiceover (default, most common)
 * D — Explainer / motion graphics: text-heavy, infographic-style
 * E — Quick-cut social ad: multi-shot montage, fast edits
 */
export type ReelArchetype = 'A' | 'B' | 'C' | 'D' | 'E'
export type QualityTier   = 'test' | 'pro'

export interface ReelRoutingContext {
  archetype:           ReelArchetype
  quality_tier:        QualityTier
  language:            string          // 'es' | 'en' | 'ca' | etc.
  has_brand_face:      boolean         // brand-person reference image/video available
  has_product_image:   boolean         // product still available for i2v
  has_brand_images:    boolean         // any brand reference images
  client_tier:         string          // starter | growth | pro
  hedra_key_set:       boolean         // HEDRA_API_KEY configured
  runway_key_set:      boolean         // RUNWAY_API_KEY configured
  higgsfield_key_set:  boolean         // HIGGSFIELD_API_KEY configured (via WaveSpeed)
}

export interface ReelRouteResult {
  // Video
  videoProvider:         VideoProviderID
  videoModel:            string
  videoMode:             VideoMode
  // TTS
  ttsProvider:           TTSProviderID
  ttsModel:              string
  requiresManualVoiceover: boolean    // true when language='ca' and no Azure key
  // Cost estimates (EUR)
  estimatedClipCostEur:  number       // per 5-second clip
  estimatedTtsCostEur:   number       // per ~30-second reel voiceover
  estimatedTotal30sEur:  number       // 6 clips × clipCost + ttsCost
  // Routing explanation
  routingReason:         string
}

/**
 * Auto-infer the reel archetype from contextual signals when the operator
 * has not explicitly picked one. Explicit selection always wins over inference.
 */
export function inferReelArchetype(ctx: {
  needs_spokesperson?: boolean
  has_product_image?:  boolean
  direction?:          string
}): ReelArchetype {
  const dir = (ctx.direction || '').toLowerCase()
  if (ctx.needs_spokesperson ||
      dir.includes('talking') || dir.includes('founder speaks') ||
      dir.includes('spokesperson') || dir.includes('talking head') ||
      dir.includes('cara a cámara') || dir.includes('habla a cámara')) {
    return 'A'
  }
  if (ctx.has_product_image ||
      dir.includes('product') || dir.includes('producto') ||
      dir.includes('showcase') || dir.includes('product reveal')) {
    return 'B'
  }
  if (dir.includes('explainer') || dir.includes('explicativo') ||
      dir.includes('motion graphic') || dir.includes('infographic') ||
      dir.includes('how it works') || dir.includes('step by step')) {
    return 'D'
  }
  if (dir.includes('quick cut') || dir.includes('fast cut') ||
      dir.includes('social ad') || dir.includes('montage') ||
      dir.includes('montaje') || dir.includes('cortes rápidos')) {
    return 'E'
  }
  return 'C' // default: lifestyle + voiceover
}

// Per-archetype model pairs [pro, test] — these are the fal.ai model IDs used
// when the provider is 'fal'. For specialist providers (Hedra/Runway/Higgsfield),
// the provider itself knows its model — videoModel is set to the provider's model.
const ARCHETYPE_FAL_MODELS: Record<
  ReelArchetype,
  { pro: string; test: string; mode: VideoMode }
> = {
  A: { pro: FAL_VIDEO_MODELS.HAPPYHORSE_T2V, test: FAL_VIDEO_MODELS.HAPPYHORSE_T2V, mode: 'text-to-video' },
  B: { pro: FAL_VIDEO_MODELS.SEEDANCE_REF,   test: FAL_VIDEO_MODELS.KLING_26_I2V,   mode: 'reference-to-video' },
  C: { pro: FAL_VIDEO_MODELS.VEO3_FAST,      test: FAL_VIDEO_MODELS.WAN_27,         mode: 'text-to-video' },
  D: { pro: FAL_VIDEO_MODELS.PIKA_22,        test: FAL_VIDEO_MODELS.PIKA_22,        mode: 'text-to-video' },
  E: { pro: FAL_VIDEO_MODELS.SEEDANCE_FAST,  test: FAL_VIDEO_MODELS.HAILUO_02,      mode: 'text-to-video' },
}

const CLIP_COST_EUR: Record<string, number> = {
  // Archetype C
  [FAL_VIDEO_MODELS.VEO3]:            1.85,
  [FAL_VIDEO_MODELS.VEO3_FAST]:       0.46,
  [FAL_VIDEO_MODELS.WAN_27]:          0.37,
  [FAL_VIDEO_MODELS.LUMA_RAY2]:       0.46,
  [FAL_VIDEO_MODELS.LUMA_RAY2_FLASH]: 0.28,
  // Archetype A
  [FAL_VIDEO_MODELS.HAPPYHORSE_T2V]:  0.74,
  [FAL_VIDEO_MODELS.HAPPYHORSE_REF]:  0.74,
  // Archetype B
  [FAL_VIDEO_MODELS.SEEDANCE_REF]:    1.39,
  [FAL_VIDEO_MODELS.SEEDANCE_T2V]:    1.25,
  [FAL_VIDEO_MODELS.SEEDANCE_FAST]:   1.11,
  [FAL_VIDEO_MODELS.KLING_26_I2V]:    0.37,
  // Archetype D
  [FAL_VIDEO_MODELS.PIKA_22]:         0.28,
  // Archetype E
  [FAL_VIDEO_MODELS.HAILUO_02]:       0.37,
  // LTX
  [FAL_VIDEO_MODELS.LTX_I2V]:         0.28,
  // Hedra (direct API, per-second)
  'hedra/character-3':                 0.25,
  // Runway Gen-4 Turbo
  'runway/gen4-turbo':                 0.23,
  // Higgsfield DoP (via WaveSpeed)
  'higgsfield/dop':                    0.30,
}

const TTS_COST_EUR_PER_30S: Record<TTSProviderID, number> = {
  elevenlabs: 0.40,   // ~1333 chars × $0.30/1k = ~€0.40 (promo price)
  openai:     0.05,   // $0.015/min × 0.5 min = $0.0075 ≈ €0.05
  minimax:    0.15,   // ~$0.15/min estimate via fal.ai
  azure:      0.10,   // ~$22/1M chars, ~450 chars/30s ≈ €0.01 (effectively free)
}

export function routeReelGeneration(ctx: ReelRoutingContext): ReelRouteResult {
  const {
    archetype, quality_tier, language,
    has_brand_face, has_product_image, has_brand_images,
    hedra_key_set, runway_key_set, higgsfield_key_set,
  } = ctx

  // ── Catalan: manual voiceover required ───────────────────────────────────
  const requiresManualVoiceover = language === 'ca'
  const ttsProvider: TTSProviderID = requiresManualVoiceover
    ? 'azure'                           // placeholder; UI shows manual badge
    : quality_tier === 'test'
      ? 'openai'
      : 'elevenlabs'
  const ttsModel = ttsProvider === ('openai' as TTSProviderID) ? 'gpt-4o-mini-tts'
    : ttsProvider === ('azure'   as TTSProviderID) ? 'microsoft/azure-neural-tts'
    : ttsProvider === ('minimax' as TTSProviderID) ? FAL_AUDIO_MODELS.MINIMAX_HD
    : 'eleven_v3'

  // ── Video routing: specialist providers first, fal.ai as default ──────────
  let videoProvider: VideoProviderID = 'fal'
  let videoModel: string
  let videoMode: VideoMode
  let reason: string

  const falPair = ARCHETYPE_FAL_MODELS[archetype]

  // Archetype A — Hedra Character 3 if key set, else HappyHorse
  if (archetype === 'A') {
    if (hedra_key_set && quality_tier === 'pro') {
      videoProvider = 'hedra'
      videoModel    = 'hedra/character-3'
      videoMode     = 'text-to-video'
      reason        = 'A/pro: Hedra Character 3 — 10-min lip-sync, purpose-built talking head'
    } else {
      videoProvider = 'fal'
      videoModel    = has_brand_face ? FAL_VIDEO_MODELS.HAPPYHORSE_REF : FAL_VIDEO_MODELS.HAPPYHORSE_T2V
      videoMode     = has_brand_face ? 'reference-to-video' : 'text-to-video'
      reason        = `A/${quality_tier}: HappyHorse${has_brand_face ? ' ref-to-video' : ' t2v'}${hedra_key_set ? '' : ' (HEDRA_API_KEY not set)'}`
    }
  // Archetype B — Higgsfield DoP for premium camera moves, else Seedance/Kling
  } else if (archetype === 'B') {
    if (higgsfield_key_set && quality_tier === 'pro') {
      videoProvider = 'higgsfield'
      videoModel    = 'higgsfield/dop'
      videoMode     = 'image-to-video'
      reason        = 'B/pro: Higgsfield DoP — signature cinematic camera moves on still imagery'
    } else if (quality_tier === 'pro') {
      videoProvider = 'fal'
      videoModel    = has_brand_images ? FAL_VIDEO_MODELS.SEEDANCE_REF : FAL_VIDEO_MODELS.SEEDANCE_T2V
      videoMode     = has_brand_images ? 'reference-to-video' : 'text-to-video'
      reason        = `B/pro: Seedance 2.0 ${has_brand_images ? 'ref' : 't2v'} — cinematic product with multi-reference`
    } else {
      videoProvider = 'fal'
      videoModel    = has_product_image ? FAL_VIDEO_MODELS.KLING_26_I2V : FAL_VIDEO_MODELS.SEEDANCE_FAST
      videoMode     = has_product_image ? 'image-to-video' : 'text-to-video'
      reason        = `B/test: ${has_product_image ? 'Kling 2.6 i2v' : 'Seedance Fast'}`
    }
  // Archetype D — Runway Gen-4 Turbo for explainers, else Pika 2.2
  } else if (archetype === 'D') {
    if (runway_key_set && quality_tier === 'pro') {
      videoProvider = 'runway'
      videoModel    = 'runway/gen4-turbo'
      videoMode     = 'text-to-video'
      reason        = 'D/pro: Runway Gen-4 Turbo + Aleph edits — best for text-overlay explainers'
    } else {
      videoProvider = 'fal'
      videoModel    = FAL_VIDEO_MODELS.PIKA_22
      videoMode     = 'text-to-video'
      reason        = `D/${quality_tier}: Pika 2.2${runway_key_set ? '' : ' (RUNWAY_API_KEY not set)'}`
    }
  // Archetypes C + E — fal.ai only
  } else {
    videoProvider = 'fal'
    videoModel    = quality_tier === 'pro' ? falPair.pro : falPair.test
    videoMode     = falPair.mode
    reason        = `${archetype}/${quality_tier}: ${videoModel.split('/').pop()}`
  }

  const estimatedClipCostEur  = CLIP_COST_EUR[videoModel] ?? 0.46
  const estimatedTtsCostEur   = requiresManualVoiceover ? 0 : (TTS_COST_EUR_PER_30S[ttsProvider] ?? 0.40)
  const estimatedTotal30sEur  = estimatedClipCostEur * 6 + estimatedTtsCostEur

  return {
    videoProvider, videoModel, videoMode,
    ttsProvider, ttsModel, requiresManualVoiceover,
    estimatedClipCostEur, estimatedTtsCostEur, estimatedTotal30sEur,
    routingReason: reason,
  }
}

export function estimateTTSCost(provider: TTSProviderID, characterCount: number): number {
  if (provider === 'openai')     return characterCount * 0.000015
  if (provider === 'minimax')    return characterCount * 0.0001
  if (provider === 'azure')      return characterCount * 0.000022
  return characterCount * 0.0003  // elevenlabs
}
