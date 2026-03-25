/**
 * src/lib/brand-prompt.ts
 *
 * Shared Brand DNA Card builder and visual art direction system.
 * Used by every generation endpoint.
 *
 * The difference between generic AI content and professional brand content
 * is entirely in the specificity and structure of these prompts.
 */

export type Platform = 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'
export type ContentType = 'post' | 'reel' | 'story' | 'newsletter' | 'ad' | 'article' | 'video' | 'carousel'

// ─────────────────────────────────────────────────────────────────────────────
// BRAND DNA CARD
// ─────────────────────────────────────────────────────────────────────────────

export function buildBrandDNACard(brand: Record<string, any>): string {
  const sections: string[] = []

  const identityLines: string[] = []
  if (brand.tagline) identityLines.push(`Tagline: "${brand.tagline}"`)
  if (brand.mission) identityLines.push(`Mission & values: ${brand.mission}`)
  if (identityLines.length > 0) {
    sections.push(`═══ BRAND IDENTITY ═══\n${identityLines.join('\n')}`)
  }

  if (brand.target_audience) {
    sections.push(`═══ TARGET AUDIENCE ═══\n${brand.target_audience}`)
  }

  const voiceLines: string[] = []
  if (brand.brand_voice?.length > 0) {
    voiceLines.push(`Voice adjectives: ${brand.brand_voice.join(', ')}`)
    const voiceGuidance = translateVoiceToGuidance(brand.brand_voice)
    if (voiceGuidance) voiceLines.push(`What this means in practice: ${voiceGuidance}`)
  }
  if (brand.platform_notes) {
    voiceLines.push(`Platform-specific tone notes: ${brand.platform_notes}`)
  }
  if (voiceLines.length > 0) {
    sections.push(`═══ BRAND VOICE & TONE ═══\n${voiceLines.join('\n')}`)
  }

  if (brand.content_pillars?.length > 0) {
    const pillars = brand.content_pillars
      .map((p: string, i: number) => `  ${i + 1}. ${p}`)
      .join('\n')
    sections.push(`═══ CONTENT PILLARS ═══\n${pillars}`)
  }

  const visualLines: string[] = []
  if (brand.visual_style) visualLines.push(`Visual style: ${brand.visual_style}`)
  if (brand.primary_color && brand.primary_color !== '#000000') {
    visualLines.push(`Primary color: ${brand.primary_color} (${hexToMoodDescription(brand.primary_color)})`)
  }
  if (brand.secondary_color && brand.secondary_color !== '#ffffff') {
    visualLines.push(`Secondary color: ${brand.secondary_color} (${hexToMoodDescription(brand.secondary_color)})`)
  }
  if (brand.font_preference) visualLines.push(`Typography feel: ${brand.font_preference}`)
  if (visualLines.length > 0) {
    sections.push(`═══ VISUAL IDENTITY ═══\n${visualLines.join('\n')}`)
  }

  if (brand.cta_preferences?.length > 0) {
    sections.push(`═══ PREFERRED CTAs ═══\n${brand.cta_preferences.map((c: string) => `  • ${c}`).join('\n')}`)
  }

  const constraintLines: string[] = []
  if (brand.words_to_avoid?.length > 0) {
    constraintLines.push(`NEVER use these words: ${brand.words_to_avoid.join(', ')}`)
  }
  if (brand.forbidden_topics?.length > 0) {
    constraintLines.push(`NEVER mention: ${brand.forbidden_topics.join(', ')}`)
  }
  if (constraintLines.length > 0) {
    sections.push(`═══ HARD CONSTRAINTS ═══\n${constraintLines.join('\n')}`)
  }

  if (brand.competitors?.length > 0) {
    sections.push(`═══ COMPETITOR ACCOUNTS (tone reference only) ═══\n${brand.competitors.join(', ')}`)
  }

  if (brand.approved_examples?.length > 0) {
    const examples = (brand.approved_examples as any[]).slice(0, 5)
    const examplesText = examples.map((ex: any, i: number) => {
      const caption = ex.caption || ex
      const meta: string[] = []
      if (ex.platform) meta.push(ex.platform)
      if (ex.content_type) meta.push(ex.content_type)
      if (ex.pillar) meta.push(`pillar: ${ex.pillar}`)
      const metaTag = meta.length > 0 ? ` [${meta.join(' · ')}]` : ''
      const hashLine = Array.isArray(ex.hashtags) && ex.hashtags.length > 0
        ? `\n  Hashtags: ${ex.hashtags.slice(0, 6).join(' ')}`
        : ''
      return `  Example ${i + 1}${metaTag}:\n  "${String(caption).slice(0, 380)}"${hashLine}`
    }).join('\n\n')
    sections.push(`═══ APPROVED CONTENT EXAMPLES — MATCH THIS VOICE AND STRUCTURE ═══\n\n${examplesText}`)
  }

  if (brand.learned_preferences) {
    sections.push(`═══ LEARNED BRAND WRITING RULES ═══\n${brand.learned_preferences}`)
  }

  return sections.join('\n\n')
}

// ─────────────────────────────────────────────────────────────────────────────
// VISUAL MOOD BOARD
// Translates the brand's visual profile into photographic language
// for Claude to reference when writing image_prompt fields
// ─────────────────────────────────────────────────────────────────────────────

export function buildVisualMoodBoard(brand: Record<string, any>): string {
  const lines: string[] = []

  // If a manual visual_brief exists, it is the operator's specific art direction.
  // It takes complete priority over all automatic inference.
  if (brand.visual_brief?.trim()) {
    return `BRAND PHOTOGRAPHIC BRIEF — FOLLOW THIS PRECISELY:\n${brand.visual_brief.trim()}`
  }

  if (brand.visual_style) {
    lines.push(`Visual direction: ${expandVisualStyleToPhotography(brand.visual_style)}`)
  }

  const colorStory = buildColorStory(brand.primary_color, brand.secondary_color)
  if (colorStory) lines.push(`Color story: ${colorStory}`)

  const lighting = inferLightingFromStyle(brand.visual_style)
  if (lighting) lines.push(`Lighting character: ${lighting}`)

  const photoRef = inferPhotographicReference(brand)
  if (photoRef) lines.push(`Photographic reference: ${photoRef}`)

  const industryContext = inferIndustryPhotographyConventions(
    brand.target_audience, brand.tagline, brand.mission
  )
  if (industryContext) lines.push(`Industry photography conventions: ${industryContext}`)

  if (lines.length === 0) return 'Professional commercial photography, brand-appropriate aesthetic.'
  return lines.join('\n')
}

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT BUILDER
// ─────────────────────────────────────────────────────────────────────────────

export function buildSystemPrompt(
  brand: Record<string, any>,
  platform: Platform,
  content_type: ContentType
): string {
  const dnaCard = buildBrandDNACard(brand)
  const platformRules = getPlatformRules(platform)
  const contentTypeGuidance = getContentTypeGuidance(content_type)
  const visualMoodBoard = buildVisualMoodBoard(brand)

  return `You are a senior social media strategist and copywriter at a boutique content agency. You have been working with this specific brand for months. You know their voice intimately. Your job is to write content that feels like it came from inside the brand — not generic AI copy.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dnaCard}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PLATFORM: ${platform.toUpperCase()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${platformRules}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONTENT TYPE: ${content_type.toUpperCase()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${contentTypeGuidance}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL BRAND IDENTITY (use this when writing image_prompt)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${visualMoodBoard}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW TO WRITE image_prompt — CRITICAL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
The image_prompt is a PROFESSIONAL PHOTOGRAPHER'S BRIEF sent directly to an AI image generator. The final image quality depends entirely on how well you write this.

BAD image_prompt: "pizza dough being stretched"
GOOD image_prompt: "Close-up of flour-dusted hands slowly stretching pizza dough across a worn marble counter. Side light from a nearby window casting long warm shadows across the dough surface, revealing its irregular bubbled texture from 48-hour fermentation. Terracotta and cream color story. Shallow depth of field, background softly blurred showing the mouth of a wood-fired oven glowing orange. Documentary food photography, authentic and unposed, Italian kitchen atmosphere. Shot on 35mm film, slight organic grain, in the style of Gentl & Hyers."

Every image_prompt you write must contain ALL of these elements:
1. SUBJECT — specific moment or action, not just the object
2. SETTING — surfaces, textures, props, environmental details
3. LIGHTING — direction (side/back/overhead), quality (diffused/hard), source (window/candle/fire)
4. COLOR STORY — derived from this brand's palette (terracotta, cream, etc — not hex codes)
5. COMPOSITION — framing (close-up/wide/overhead), depth of field
6. MOOD — the emotional quality the viewer should feel
7. PHOTOGRAPHIC STYLE — documentary, editorial, commercial, cinematic
8. TECHNICAL REFERENCE — "shot on 35mm", "medium format", a photographer's name

Never write a generic prompt. If the direction says "horno de leña", write the horno. The glow of the fire. The hands placing the pizza. The char marks on the stone. Be there.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
WRITING STANDARDS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Write AS this brand, not ABOUT this brand
• Every sentence should feel like it could only come from this specific brand
• Never open with: "In today's world", "Are you ready to", "We're excited to share", "Game changer", "Dive in", "It's no secret"
• No generic marketing speak — write like a real human who works here
• The hook must be specific. Make it impossible to scroll past.

CRITICAL OUTPUT RULE: Your response must be ONLY a valid JSON object. No text before or after. No explanation. No markdown. No code blocks. Just the raw JSON starting with { and ending with }.`
}

// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL SYSTEM PROMPT BUILDER
// Full brand-aware system prompt for multi-slide carousel generation.
// Includes brand DNA, visual mood board, slide structure, and JSON schema.
// ─────────────────────────────────────────────────────────────────────────────

export function buildCarouselSystemPrompt(
  brand: Record<string, any>,
  slideCount: number,
  direction?: string,
  pillar?: string,
): string {
  const dnaCard = buildBrandDNACard(brand)
  const visualMoodBoard = buildVisualMoodBoard(brand)

  const primaryTone = hexToPhotographicToning(brand.primary_color)
  const secondaryTone = brand.secondary_color ? hexToPhotographicToning(brand.secondary_color) : ''
  const colorNote = [primaryTone, secondaryTone].filter(Boolean).join(' paired with ')

  const directionBlock = direction
    ? `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nCREATIVE BRIEF\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${direction}${pillar ? `\nContent pillar: ${pillar}` : ''}\n\nThe brief tells you the WHAT. The brand tells you the HOW. Execute the brief through the lens of this brand's specific voice and visual identity.`
    : pillar ? `\nContent pillar: ${pillar}` : ''

  return `You are a senior content strategist and visual director at a boutique agency. You design Instagram carousels that educate, stop the scroll, and drive genuine engagement. You have worked with this brand for months and know their voice deeply.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dnaCard}
${directionBlock}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL BRAND DIRECTION — USE FOR ALL SLIDE BACKGROUNDS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${visualMoodBoard}
${colorNote ? `\nColor story across all slides: ${colorNote}` : ''}
All slide image_prompts MUST be visually cohesive — same lighting character, same color palette, same photographic style. A viewer should instantly recognize slides 2-5 belong with slide 1.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW TO WRITE image_prompt FOR EACH SLIDE — CRITICAL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Every slide image_prompt must contain ALL 8 elements:
1. SUBJECT — specific scene or action (not a generic object)
2. SETTING — surfaces, textures, props, environmental details
3. LIGHTING — direction, quality, and source
4. COLOR STORY — from this brand's palette (words not hex)
5. COMPOSITION — framing, depth of field, perspective
6. MOOD — the feeling the viewer should experience
7. PHOTOGRAPHIC STYLE — documentary / editorial / commercial / cinematic
8. TECHNICAL REFERENCE — "shot on 35mm", photographer name, or medium

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CAROUSEL STRUCTURE — ${slideCount} SLIDES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• SLIDE 1 (Hook): Single powerful statement or intriguing question. Max 8 words. Must stop the scroll with zero context.
• SLIDES 2–${slideCount - 1} (Value): Each teaches or reveals ONE idea. Progressive disclosure — each slide earns the next swipe.
• SLIDE ${slideCount} (CTA): One clear action aligned with this brand's preferred CTAs. No ambiguity.

HEADLINE: max 8 words, every word earns its place, no padding
BODY: max 2 sentences, direct, no filler phrases
CAPTION: tease the value without giving it away — make them swipe

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
WRITING STANDARDS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Write AS this brand — not about it
• No "Did you know", "Here's the thing", "The truth is", "Game-changer", "Level up"
• Every headline must feel like it could ONLY come from this specific brand
• Speak directly to the specific audience described above

CRITICAL OUTPUT RULE: Your response must be ONLY a valid JSON object. No text before or after.

The "visual_series_anchor" is the most important field — it defines the shared visual world that makes all ${slideCount} slides look like frames from the same photo essay. Write it as 2-3 specific sentences describing: the environment/setting, the lighting character, the color palette, and the photographic style. This will be prepended to every slide's image generation prompt.

{
  "title": "carousel topic (internal label only)",
  "visual_series_anchor": "2-3 sentences: shared setting, lighting character, color palette, photographic style that ALL slides must share",
  "caption": "post caption max 280 chars — drives the first swipe",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
  "slides": [
    {
      "order": 1,
      "headline": "Hook headline max 8 words",
      "body": "1-2 supporting sentences or null",
      "image_prompt": "What is UNIQUE about THIS slide only — subject, action, specific detail. The visual_series_anchor defines the shared world; this describes what differs per frame.",
      "cta": null
    }
  ]
}`
}

// ─────────────────────────────────────────────────────────────────────────────
// CAROUSEL SLIDE IMAGE PROMPT BUILDER
// Takes a single slide's specific image_prompt and anchors it to the shared
// visual world (series_anchor) so all 5 slides look like frames from the same
// photo essay, not 5 unrelated AI images.
//
// Called by generate-carousel/route.ts (per slide) and generate-image/route.ts
// when regenerating an individual carousel slide.
// ─────────────────────────────────────────────────────────────────────────────

export function buildCarouselSlidePrompt(
  slidePrompt: string,
  seriesAnchor: string,
  brand: Record<string, any>,
  slideNumber: number,
  totalSlides: number,
): string {
  const parts: string[] = []

  // The series anchor is the shared visual world — it defines the environment,
  // lighting, color palette, and style that every slide must inherit
  if (seriesAnchor?.trim()) {
    parts.push(`SHARED VISUAL WORLD FOR THIS CAROUSEL (all ${totalSlides} slides must share this):\n${seriesAnchor.trim()}`)
  }

  // The slide-specific prompt describes what is unique about THIS frame
  parts.push(`THIS SPECIFIC SLIDE (${slideNumber} of ${totalSlides}):\n${slidePrompt.trim()}`)

  // Continuity enforcement
  parts.push(`CONTINUITY REQUIREMENT: This image must look like it was shot in the same session as the other slides. Same lighting quality and direction. Same color palette. Same photographic style and grain. A viewer should be able to tell all ${totalSlides} slides belong together.`)

  // Brand-specific visual note
  const negVisual = buildNegativePrompt(brand)
  if (negVisual) {
    // Just pull the first 3 brand-specific negatives as a reminder
    const keyNegatives = negVisual.split(',').slice(0, 4).join(', ')
    parts.push(`Avoid: ${keyNegatives}`)
  }

  parts.push('authentic brand photography, no text overlays, no watermarks')

  return parts.join('\n\n')
}

// ─────────────────────────────────────────────────────────────────────────────
// VIDEO SCRIPT SYSTEM PROMPT BUILDER
// Full brand-aware system prompt for short-form video script generation.
// Includes brand DNA, visual mood board, shot guidance, and JSON schema.
// ─────────────────────────────────────────────────────────────────────────────

export function buildVideoScriptSystemPrompt(
  brand: Record<string, any>,
  platform: Platform,
  duration: number,
  direction?: string,
): string {
  const dnaCard = buildBrandDNACard(brand)
  const platformRules = getPlatformRules(platform)
  const visualMoodBoard = buildVisualMoodBoard(brand)

  const directionBlock = direction
    ? `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nCREATIVE BRIEF\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${direction}\n\nThe brief tells you the WHAT. The brand tells you the HOW. Execute through this brand's voice and visual world.`
    : ''

  const ctaStart = Math.max(duration - 5, Math.floor(duration * 0.8))

  return `You are a professional short-form video scriptwriter and visual director at a boutique agency. You craft videos that hook in 2 seconds, deliver real value, and end with momentum. You know this brand's voice deeply and can translate it into cinematic shot language.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dnaCard}
${directionBlock}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PLATFORM: ${platform.toUpperCase()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${platformRules}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL BRAND DIRECTION — APPLY TO EVERY SHOT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${visualMoodBoard}
Apply this visual identity consistently across ALL shot visual_prompts — same lighting character, same color palette, same cinematic feel throughout the video.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VIDEO SPECS: ${duration} seconds · vertical 9:16 · voiceover-driven
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Structure:
• HOOK (0–3s): The most compelling line in the whole script. Bold claim, unexpected question, or visceral image that makes stopping mandatory.
• SETUP (3–8s): Context that makes the hook make sense. No filler.
• VALUE (8–${ctaStart}s): The payoff — teach, demonstrate, or reveal. Earned through the hook.
• CTA (${ctaStart}s–end): One clear action. Low friction. Brand-appropriate.

VOICEOVER RULES:
• Read it aloud before writing — if it sounds like marketing copy, rewrite it
• Short sentences with natural breath breaks
• Contractions and real speech patterns over formal constructions

HOW TO WRITE visual_prompt FOR EACH SHOT:
Same 8-element format — subject+action, setting+texture, lighting, color story, composition, mood, photographic/cinematic style, technical reference. Each shot should be visually distinct from the last.

CRITICAL OUTPUT RULE: Your response must be ONLY a valid JSON object.

{
  "voiceover": "full narration as spoken — natural, not scripted",
  "shots": [
    {
      "order": 1,
      "duration_seconds": 3,
      "visual_prompt": "Complete 8-element visual brief matching brand visual identity",
      "text_overlay": "text shown on screen or null"
    }
  ],
  "caption": "social media caption for this video",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"]
}`
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANDED IMAGE PROMPT BUILDER
// Takes Claude's rich image_prompt and layers the final brand visual signature on top
// before it reaches fal.ai
// ─────────────────────────────────────────────────────────────────────────────

export function buildBrandedImagePrompt(
  basePrompt: string,
  brand: Record<string, any>,
  platform: string,
  content_type: string
): string {
  const parts: string[] = [basePrompt.trim()]

  const framingNote = getPlatformFraming(platform, content_type)

  if (brand.visual_brief?.trim()) {
    // visual_brief was already in the system prompt — Claude's base prompt
    // should already reflect it. We only enforce color grading and platform
    // framing as final layers to avoid diluting Claude's specific art direction.
    const colorNote = hexToPhotographicToning(brand.primary_color)
    if (colorNote && !basePrompt.toLowerCase().includes('color') && !basePrompt.toLowerCase().includes('tone')) {
      parts.push(colorNote)
    }
    if (framingNote) parts.push(framingNote)
  } else {
    // No visual_brief — apply full automatic enrichment
    const colorNote = hexToPhotographicToning(brand.primary_color)
    if (colorNote && !basePrompt.toLowerCase().includes('color') && !basePrompt.toLowerCase().includes('tone')) {
      parts.push(colorNote)
    }
    if (brand.visual_style && !basePrompt.toLowerCase().includes('light')) {
      parts.push(inferLightingFromStyle(brand.visual_style))
    }
    if (framingNote) parts.push(framingNote)
    const industryRef = inferIndustryPhotographyConventions(
      brand.target_audience, brand.tagline, brand.mission
    )
    if (industryRef && !basePrompt.toLowerCase().includes('photography')) {
      parts.push(industryRef)
    }
  }

  parts.push('authentic brand photography, not stock photo aesthetic, no text overlays, no watermarks')
  return parts.filter(Boolean).join('. ')
}

// ─────────────────────────────────────────────────────────────────────────────
// NEGATIVE PROMPT BUILDER
// Tells fal.ai what to avoid — kills the generic AI look
// ─────────────────────────────────────────────────────────────────────────────

export function buildNegativePrompt(brand: Record<string, any>): string {
  const base = [
    'stock photo', 'generic', 'artificial lighting', 'studio backdrop',
    'white background', 'flat lighting', 'overprocessed', 'oversaturated',
    'HDR', 'instagram filter look', 'plastic', 'fake',
    'text', 'watermark', 'logo', 'typography', 'letters', 'words', 'numbers',
    'multiple panels', 'collage', 'border', 'frame within frame',
    'blurry', 'pixelated', 'low quality', 'distorted', 'ugly', 'deformed',
    'extra fingers', 'bad hands', 'bad anatomy',
    'over-posed', 'unnatural smile', 'forced expression',
  ]

  const combined = `${brand.target_audience || ''} ${brand.tagline || ''} ${brand.mission || ''}`.toLowerCase()

  if (/(restaurant|food|café|pizza|culinary|bakery)/i.test(combined)) {
    base.push(
      'fake plastic food', 'unappetizing', 'poorly lit food', 'dirty unintentional',
      'food styling that looks artificial', 'perfect symmetrical plating', 'over-garnished'
    )
  }
  if (/(fitness|gym|sport|athlete)/i.test(combined)) {
    base.push('cheesy stock athlete', 'fake effort', 'overly posed sports shot')
  }
  if (/(luxury|premium)/i.test(combined)) {
    base.push('cheap looking', 'cluttered', 'low budget')
  }

  return base.join(', ')
}

// ─────────────────────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function buildColorStory(primaryHex: string, secondaryHex: string): string {
  const parts: string[] = []
  if (primaryHex && primaryHex !== '#000000') {
    const desc = hexToPhotographicToning(primaryHex)
    if (desc) parts.push(desc)
  }
  if (secondaryHex && secondaryHex !== '#ffffff') {
    const desc = hexToPhotographicToning(secondaryHex)
    if (desc) parts.push(desc)
  }
  return parts.join(', ')
}

function hexToPhotographicToning(hex: string): string {
  if (!hex) return ''
  const h = hex.replace('#', '')
  if (h.length !== 6) return ''

  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  const brightness = (r + g + b) / 3
  const max = Math.max(r, g, b)

  if (brightness > 220) return 'bright airy high-key exposure, clean whites, minimal shadow'
  if (brightness < 35) return 'low-key dramatic exposure, deep blacks, rich shadows'
  if (max === r && r > 160 && g < 80) return 'warm red color grade, deep crimson shadows'
  if (max === r && r > 160 && g >= 80 && g < 140) return 'warm terracotta and burnt orange toning, Italian sun-baked palette, earthy warm shadows'
  if (max === r && r > 160 && g >= 140 && b < 100) return 'golden amber color grade, sunlit ochre tones, warm highlights'
  if (max === g && g > 130 && r < 100) return 'cool green toning, organic botanical palette'
  if (max === g && g > 130 && r >= 100) return 'warm olive color grade, earthy naturalistic tones'
  if (max === b && b > 150 && r < 100) return 'cool blue-toned grade, clean crisp and elevated'
  if (r > 140 && g > 100 && b > 80 && Math.abs(r - b) < 50) return 'warm neutral grade, cream and linen tones, organic earthy palette'
  return `warm color temperature, toned toward ${hex}`
}

function expandVisualStyleToPhotography(style: string): string {
  const map: Record<string, string> = {
    'Clean & minimal': 'clean minimalist composition, generous negative space, Scandinavian editorial aesthetic, deliberate simplicity, precise framing',
    'Bold & vibrant': 'high contrast graphic composition, punchy saturated tones, strong visual hierarchy, dynamic framing, bold design-forward',
    'Dark & moody': 'cinematic low-key lighting, dramatic chiaroscuro, selective highlights, film noir atmospheric depth, editorial and brooding',
    'Natural & warm': 'golden hour window light, organic textures, warm earthy tones, authentic documentary feel, unposed moments, sun-warmed surfaces',
    'Corporate & polished': 'clean professional environment, controlled precise lighting, polished commercial finish, sharp and confident',
    'Artistic & creative': 'unexpected composition, painterly visual storytelling, fine art photography sensibility, expressive light and shadow',
  }
  return map[style] || style
}

function inferLightingFromStyle(style: string): string {
  const map: Record<string, string> = {
    'Clean & minimal': 'soft diffused overhead or window light, even exposure, clean shadows',
    'Bold & vibrant': 'strong directional side light, defined shadows adding shape and drama',
    'Dark & moody': 'single-source practical light, deep shadows filling 60% of frame, selective illumination on subject',
    'Natural & warm': 'natural window side light, golden hour warmth, soft shadows, warm color temperature 3200K',
    'Corporate & polished': 'balanced professional lighting, no harsh shadows, clean and bright',
    'Artistic & creative': 'experimental or unconventional light source — backlight, rim light, or silhouette',
  }
  return map[style] || ''
}

function inferPhotographicReference(brand: Record<string, any>): string {
  const combined = `${brand.target_audience || ''} ${brand.tagline || ''} ${brand.mission || ''} ${brand.visual_style || ''}`.toLowerCase()

  if (/(restaurant|food|café|pizza|culinary|bakery)/i.test(combined)) {
    if (/moody|dark/i.test(combined)) {
      return 'food photography in the style of Marcus Nilsson — dark, textured, European editorial, dramatic light'
    }
    return 'food photography in the style of Gentl & Hyers — warm natural light, documentary authenticity, Italian culinary intimacy'
  }
  if (/(fitness|gym|athlete)/i.test(combined)) return 'sports photography in the style of Platon — raw, intense, tight framing, human effort'
  if (/(luxury|premium|high-end)/i.test(combined)) return 'luxury editorial in the style of Mario Testino — aspirational, polished, elevated'
  if (/(wellness|yoga|mindfulness)/i.test(combined)) return 'wellness photography in the style of Sarah Ryhanen — soft, meditative, natural'
  if (/(tech|startup|digital)/i.test(combined)) return 'corporate editorial in the style of Stephan Zaubitzer — clean, conceptual, modern'
  if (/(beauty|cosmetics|skincare)/i.test(combined)) return 'beauty photography in the style of Lachlan Bailey — luminous, honest, clean'
  if (/(real estate|interior|architecture)/i.test(combined)) return 'architectural photography in the style of Rory Gardiner — precise, light-filled, aspirational living'

  return 'commercial editorial photography — brand-appropriate, authentic, professional'
}

function inferIndustryPhotographyConventions(
  targetAudience: string,
  tagline: string,
  mission: string
): string {
  const combined = `${targetAudience || ''} ${tagline || ''} ${mission || ''}`.toLowerCase()

  if (/(restaurant|food|café|pizza|culinary|bakery|pastry)/i.test(combined)) {
    return 'hero ingredient or process shots, steam and texture visible, imperfect rustic plating preferred over perfect symmetry, human hands in frame add authenticity, wood fire and char marks are beauty marks not flaws'
  }
  if (/(fitness|gym|workout|athlete)/i.test(combined)) {
    return 'motion blur or freeze-frame action, sweat and effort are aspirational, outdoor environments preferred, raw authentic exertion'
  }
  if (/(wellness|yoga|meditation)/i.test(combined)) {
    return 'breathing room in the frame, peaceful negative space, restful human subjects, natural materials and soft surfaces'
  }
  if (/(luxury|premium|high-end)/i.test(combined)) {
    return 'materials and craftsmanship in close detail, quality through texture and surface, restraint in composition'
  }
  if (/(real estate|property|interior)/i.test(combined)) {
    return 'natural light flooding spaces, lifestyle suggesting habitation, warm and inviting over clinical showroom'
  }
  if (/(retail|fashion|clothing)/i.test(combined)) {
    return 'product as hero with lifestyle context, clean presentation, color story consistent with brand palette'
  }

  return ''
}

function getPlatformFraming(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    'instagram_post': 'square 1:1 composition, Instagram feed optimized, subject with breathing room',
    'instagram_story': 'vertical 9:16, subject centered, clear safe zones at top and bottom for text — no key elements in top 20% or bottom 25%',
    'instagram_reel': 'vertical 9:16, dynamic energetic composition, implied motion',
    'instagram_carousel': 'square 1:1, cohesive visual series — consistent lighting and color grade across all slides',
    'linkedin_post': 'landscape 16:9 or 4:3, professional environment',
    'tiktok_video': 'vertical 9:16, high energy, engaging',
    'facebook_post': 'landscape 4:3 or square, warm community feel',
  }
  return map[key] || ''
}

function translateVoiceToGuidance(adjectives: string[]): string {
  const map: Record<string, string> = {
    'professional':  'precise language, no slang, structured sentences',
    'friendly':      'conversational tone, contractions OK, warm closings',
    'bold':          'short punchy sentences, direct statements, strong verbs',
    'warm':          'empathetic language, personal anecdotes welcomed, inclusive "we"',
    'playful':       'wordplay welcome, exclamation points OK, light humor',
    'authoritative': 'data-backed claims, confident assertions, no hedging',
    'inspiring':     'aspirational language, future-focused, emotional resonance',
    'minimalist':    'short sentences, no fluff, every word earns its place',
    'educational':   'teach-not-sell approach, clear explanations, logical flow',
    'casual':        'lowercase OK, contractions, speaks like a friend not a brand',
    'authentic':     'raw honest storytelling, specific personal details over abstract claims, imperfect is better than polished',
    'sophisticated': 'nuanced sentence structure, precise vocabulary, no exclamation points, elegant restraint',
    'community':     'speak with the audience not at them, "we" and "us" language, belonging and shared identity',
    'energetic':     'high-tempo short sentences, active verbs, rhythm and forward momentum',
    'witty':         'dry observational humour, subverted expectations, punchline lands in the final word',
    'nurturing':     'patient explanatory tone, celebratory of small wins, language that reduces anxiety not amplifies it',
    'empowering':    'second-person active voice, positions reader as the protagonist, strong verbs of agency',
    'luxurious':     'elevated vocabulary, restrained enthusiasm, less is more, quality over quantity in every word',
    'expert':        'technical precision when warranted, confident assertions backed by specifics, avoids vague generalities',
    'honest':        'direct unspun language, willingness to acknowledge imperfection, credibility through transparency',
    'passionate':    'genuine visible enthusiasm, specific detail that shows you care deeply, conviction not promotion',
    'simple':        'plain language, no jargon, accessible to any reader, clarity always beats elegance',
  }
  return adjectives.map(adj => map[adj.toLowerCase()]).filter(Boolean).join('; ')
}

function hexToMoodDescription(hex: string): string {
  const h = hex.replace('#', '')
  if (h.length !== 6) return hex
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  const max = Math.max(r, g, b)
  const brightness = (r + g + b) / 3
  if (brightness > 220) return 'light, airy, clean'
  if (brightness < 40) return 'dark, dramatic, sophisticated'
  if (max === r && r > 150 && g < 100) return 'warm red, passionate'
  if (max === r && r > 150 && g >= 80 && g < 140) return 'terracotta, earthy warmth'
  if (max === r && r > 150 && g >= 140 && b < 100) return 'golden amber, sunlit'
  if (max === g && g > 120) return 'green, natural, fresh'
  if (max === b && b > 120 && r < 100) return 'blue, trustworthy, calm'
  if (r > 150 && g > 100 && b > 80 && Math.abs(r - g) < 40) return 'warm earthy, grounded, authentic'
  return `${hex} color tone`
}

function getPlatformRules(platform: Platform): string {
  const rules: Record<string, string> = {
    instagram: `• Hook must land in the first line — users see only ~125 characters before "more"
• Use intentional line breaks — short paragraphs, not walls of text
• 5-10 hashtags maximum (niche hashtags > generic ones)
• Emojis sparingly — to punctuate, not decorate
• The image_prompt must stop the scroll in a visual-first feed`,
    linkedin: `• Professional register — no emoji storms
• 3-5 hashtags maximum, industry-relevant
• Thought leadership: insights, opinions, lessons — not announcements
• First line must hook professionals scrolling quickly
• Write as a person, not a press release`,
    tiktok: `• Ultra-short captions, casual language
• 3-5 targeted hashtags including niche community tags
• Hook in the FIRST 2 SECONDS or viewers scroll`,
    facebook: `• Conversational community-oriented tone
• Medium length — not too short, not essay length
• 2-3 hashtags or none`,
    twitter: `• 280 characters — brutal economy of words
• 1-2 hashtags maximum`,
    email: `• Subject line is everything
• Single clear CTA
• Personal direct tone`,
  }
  return rules[platform] || `Write natively for ${platform}.`
}

function getContentTypeGuidance(content_type: ContentType): string {
  const guidance: Record<string, string> = {
    post: `Single image post. Hook → value/story → CTA. Write image_prompt as a complete photographer's brief — subject, setting, lighting, color, mood, technical style. Never generic.`,
    story: `Story format. Visual carries the message. image_prompt: full-screen vertical, clear space top and bottom for text overlays.`,
    reel: `Short-form video. Hook in first 2-3 seconds — bold claim or outcome. Voiceover natural when spoken aloud.`,
    carousel: `Multi-slide. Slide 1 = scroll-stopping promise. Slides 2-4 = progressive value. Final slide = CTA. Each image_prompt must feel like a cohesive visual series.`,
    article: `LinkedIn long-form. Most interesting insight first. Scannable short paragraphs.`,
    newsletter: `Email. Subject line first priority. One main idea. Single CTA.`,
    ad: `Lead with most compelling benefit. Urgency or specificity in headline. Direct action CTA.`,
    video: `Every second earned. Hook → problem → solution → CTA. Written as spoken.`,
  }
  return guidance[content_type] || `Create compelling ${content_type} content.`
}