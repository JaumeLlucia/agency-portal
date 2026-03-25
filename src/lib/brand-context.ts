/**
 * src/lib/brand-context.ts
 *
 * Brand intelligence injection utilities.
 * The canonical high-quality prompt builders are in brand-prompt.ts.
 * This module provides buildBrandIntelligence (used by buildCaptionSystemPrompt),
 * platform context helpers, model routing, and cost estimation.
 *
 * generate-carousel and generate-script routes import directly from brand-prompt.ts.
 */

import { buildBrandedImagePrompt as _buildBrandedImagePrompt } from '@/lib/brand-prompt'

export type BrandRecord = Record<string, any>
export type Platform = 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'
export type ContentType = 'post' | 'reel' | 'story' | 'newsletter' | 'ad' | 'article' | 'video' | 'carousel'

// ─── Field normaliser ────────────────────────────────────────────────────────
// Handles the voice_adjectives / brand_voice naming split in the DB.
// Whichever field exists, we get a clean string[].
function voice(brand: BrandRecord): string[] {
  return brand.brand_voice || brand.voice_adjectives || []
}

function arr(val: any): string[] {
  if (Array.isArray(val)) return val.filter(Boolean)
  if (typeof val === 'string') return val.split('\n').map((s: string) => s.trim()).filter(Boolean)
  return []
}

// ─── Core brand intelligence block ──────────────────────────────────────────
// Used in every system prompt regardless of content type.
export function buildBrandIntelligence(brand: BrandRecord): string {
  const voiceList    = voice(brand)
  const pillars      = arr(brand.content_pillars)
  const forbidden    = arr(brand.forbidden_topics)
  const wordsAvoid   = arr(brand.words_to_avoid)
  const ctas         = arr(brand.cta_preferences)
  const competitors  = arr(brand.competitors)
  const platformNote = brand.platform_notes?.trim() || ''
  const learned      = brand.learned_preferences?.trim() || ''

  const lines: string[] = []

  lines.push('═══════════════════════════════════════')
  lines.push('BRAND INTELLIGENCE')
  lines.push('═══════════════════════════════════════')
  lines.push('')

  // Identity
  lines.push('── IDENTITY ──')
  lines.push(`Brand: ${brand.tagline || '(no tagline)'}`)
  if (brand.mission) lines.push(`Mission: ${brand.mission}`)
  lines.push('')

  // Audience
  lines.push('── TARGET AUDIENCE ──')
  lines.push(brand.target_audience || '(not specified)')
  lines.push('')

  // Voice
  lines.push('── BRAND VOICE ──')
  lines.push(voiceList.length ? voiceList.join(' · ') : '(not specified)')
  if (wordsAvoid.length) lines.push(`Words to NEVER use: ${wordsAvoid.join(', ')}`)
  lines.push('')

  // Content pillars
  if (pillars.length) {
    lines.push('── CONTENT PILLARS ──')
    pillars.forEach((p, i) => lines.push(`${i + 1}. ${p}`))
    lines.push('')
  }

  // Visual identity
  lines.push('── VISUAL IDENTITY ──')
  lines.push(`Style: ${brand.visual_style || '(not specified)'}`)
  if (brand.primary_color) lines.push(`Primary colour: ${brand.primary_color}`)
  if (brand.secondary_color) lines.push(`Secondary colour: ${brand.secondary_color}`)
  if (brand.font_preference) lines.push(`Font preference: ${brand.font_preference}`)
  lines.push('')

  // CTAs
  if (ctas.length) {
    lines.push('── PREFERRED CTAs ──')
    ctas.forEach(c => lines.push(`· ${c}`))
    lines.push('')
  }

  // Hard limits
  if (forbidden.length) {
    lines.push('── HARD LIMITS — NEVER APPEAR IN ANY CONTENT ──')
    forbidden.forEach(f => lines.push(`✗ ${f}`))
    lines.push('')
  }

  // Competitors (tone reference only)
  if (competitors.length) {
    lines.push('── COMPETITOR TONE REFERENCE (do NOT copy, use as contrast) ──')
    lines.push(competitors.join(', '))
    lines.push('')
  }

  // Platform-specific notes
  if (platformNote) {
    lines.push('── PLATFORM NOTES ──')
    lines.push(platformNote)
    lines.push('')
  }

  // Learned preferences (auto-extracted from approval history)
  if (learned) {
    lines.push('── LEARNED PREFERENCES (extracted from approved content) ──')
    lines.push(learned)
    lines.push('')
  }

  // Approved examples — best reference posts for style matching
  const approvedExamples = Array.isArray(brand.approved_examples) ? brand.approved_examples.slice(0, 3) : []
  if (approvedExamples.length > 0) {
    lines.push('── APPROVED CONTENT EXAMPLES — MATCH THIS VOICE AND STRUCTURE ──')
    approvedExamples.forEach((ex: any, i: number) => {
      const meta: string[] = []
      if (ex.platform) meta.push(ex.platform)
      if (ex.content_type) meta.push(ex.content_type)
      if (ex.pillar) meta.push(ex.pillar)
      const caption = String(ex.caption || '').slice(0, 300)
      lines.push(`  [${i + 1}${meta.length ? ' · ' + meta.join(' · ') : ''}]`)
      lines.push(`  "${caption}"`)
      if (Array.isArray(ex.hashtags) && ex.hashtags.length > 0) {
        lines.push(`  ${ex.hashtags.slice(0, 6).join(' ')}`)
      }
    })
    lines.push('')
  }

  lines.push('═══════════════════════════════════════')

  return lines.join('\n')
}

// ─── Platform context ────────────────────────────────────────────────────────
export function platformContext(platform: Platform, content_type: ContentType): string {
  const specs: Record<string, string> = {
    instagram: 'Caption max 2,200 chars. Hook in first line (no truncation). 3–5 hashtags minimum, 15–20 optimal. Emoji use encouraged but not excessive. Conversational tone.',
    linkedin: 'Professional tone. Hook in first line — must stand alone before "see more". Use line breaks for readability. 3–5 hashtags max. No emoji spam. Long-form welcome.',
    facebook: 'Conversational. Slightly longer captions OK. Community-focused CTAs. 2–5 hashtags. Emojis welcome.',
    tiktok: 'Casual, high-energy, trend-aware. Caption under 150 chars ideal. 3–5 hashtags. CTA to engage (duet, stitch, comment).',
    twitter: 'Under 280 chars. Punchy. One clear idea. 1–2 hashtags max.',
    email: 'Subject line + preview text matter most. Scannable structure. Single clear CTA. No hashtags.',
  }

  const typeNotes: Record<string, string> = {
    reel: 'Hook must land in first 1–2 seconds. Vertical 9:16. Under 60s. Pattern interrupt early.',
    story: 'Vertical 9:16. Text visible on screen. Simple CTA (swipe up / tap). Very short copy.',
    carousel: 'Slide 1 = hook (stop the scroll). Each slide builds on previous. Last slide = CTA.',
    newsletter: 'Subject line is everything. Preview text reinforces open rate. Scannable body. Single CTA.',
  }

  const base = specs[platform] || 'Follow platform best practices.'
  const type = typeNotes[content_type] || ''

  return [
    `── PLATFORM: ${platform.toUpperCase()} ──`,
    base,
    type ? `── FORMAT: ${content_type.toUpperCase()} ──` : '',
    type,
  ].filter(Boolean).join('\n')
}

// ─── Caption system prompt ───────────────────────────────────────────────────
export function buildCaptionSystemPrompt(
  brand: BrandRecord,
  platform: Platform,
  content_type: ContentType,
): string {
  return `You are an expert social media copywriter working for a content agency.
You write in the brand's voice, not your own.

${buildBrandIntelligence(brand)}

${platformContext(platform, content_type)}

RULES:
- Write EXCLUSIVELY in the brand voice described above
- Never invent facts about the brand not provided
- Never use words from the "Words to NEVER use" list
- Never mention forbidden topics
- Image prompt must be a standalone Midjourney/Flux-style visual description
- Image prompt must reference: visual style, brand colours, and mood

RESPONSE: valid JSON only — no markdown, no preamble, no explanation.

{
  "caption": "full caption text",
  "hashtags": ["hashtag1", "hashtag2"],
  "image_prompt": "detailed visual generation prompt aligned with brand visual identity",
  "pillar": "content pillar this post belongs to"
}`
}

// ─── Reel/video system prompt ────────────────────────────────────────────────
export function buildScriptSystemPrompt(
  brand: BrandRecord,
  platform: Platform,
  duration: number,
): string {
  return `You are a professional short-form video scriptwriter for a content agency.
You write for the brand's voice and audience, not generically.

${buildBrandIntelligence(brand)}

${platformContext(platform, 'reel')}

VIDEO SPECS: ${duration} seconds · vertical 9:16 · voiceover-driven

RULES:
- Hook must be the most compelling line — it runs during the first 2 seconds
- Each shot should be visually distinct and achievable with AI video generation
- Voiceover must sound natural when read aloud — not like an ad script
- Never use words from the "Words to NEVER use" list

RESPONSE: valid JSON only — no markdown, no preamble.

{
  "voiceover": "full narration text as spoken",
  "shots": [
    {
      "order": 1,
      "duration_seconds": 5,
      "visual_prompt": "detailed AI video/image generation prompt for this shot",
      "text_overlay": "text shown on screen or null"
    }
  ],
  "caption": "social media caption for this video",
  "hashtags": ["hashtag1", "hashtag2"]
}`
}

// ─── Carousel system prompt ──────────────────────────────────────────────────
export function buildCarouselSystemPrompt(
  brand: BrandRecord,
  slideCount: number,
): string {
  return `You are a professional social media carousel designer working for a content agency.
You design for the brand's voice and audience, not generically.

${buildBrandIntelligence(brand)}

${platformContext('instagram', 'carousel')}

CAROUSEL SPECS: ${slideCount} slides · square 1:1

SLIDE RULES:
- Slide 1: Hook only — one punchy headline, no body text needed
- Slides 2–${slideCount - 1}: Each teaches or reveals one idea
- Slide ${slideCount}: CTA — clear next action
- Headline max 8 words. Body max 2 sentences.
- Each image_prompt must be visually consistent (same style, colour palette)
- Colours must reference brand: primary ${brand.primary_color || '#000'}, secondary ${brand.secondary_color || '#fff'}

RESPONSE: valid JSON only — no markdown, no preamble.

{
  "title": "carousel topic",
  "caption": "post caption",
  "hashtags": ["hashtag1"],
  "slides": [
    {
      "order": 1,
      "headline": "short punchy text",
      "body": "supporting text or null",
      "image_prompt": "detailed visual prompt for this slide background",
      "cta": null
    }
  ]
}`
}

// ─── Image prompt enricher ───────────────────────────────────────────────────
// Delegates to buildBrandedImagePrompt from brand-prompt.ts for full visual
// brand treatment (color-to-photography translation, lighting inference,
// photographic references, platform framing).
export function enrichImagePrompt(
  rawPrompt: string,
  brand: BrandRecord,
  platform: Platform,
  content_type: ContentType,
): string {
  return _buildBrandedImagePrompt(rawPrompt, brand, platform, content_type)
}

// ─── Model router ────────────────────────────────────────────────────────────
export function selectModel(
  platform: Platform,
  content_type: ContentType,
  is_hero = false,
): 'claude' | 'deepseek' {
  if (platform === 'linkedin') return 'claude'
  if (platform === 'email') return 'claude'
  if (content_type === 'newsletter') return 'claude'
  if (content_type === 'reel') return 'claude'
  if (content_type === 'carousel') return 'claude'
  if (is_hero) return 'claude'
  return 'deepseek'
}

// ─── Cost estimator ──────────────────────────────────────────────────────────
export function estimateCost(
  model: 'claude' | 'deepseek',
  inputTokens: number,
  outputTokens: number,
): number {
  if (model === 'claude') return (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000
  return (inputTokens * 0.25 + outputTokens * 1.01) / 1_000_000
}