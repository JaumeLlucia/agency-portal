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

  // Brand visual assets — analyzed descriptions from uploaded photos/logos
  // These are stored once when images are uploaded and injected into every generation prompt.
  if (Array.isArray(brand.brand_images) && brand.brand_images.length > 0) {
    const analyzed = brand.brand_images
      .filter((img: any) => img.analysis?.trim())
      .map((img: any) => `  [${img.label}]: ${img.analysis}`)
    if (analyzed.length > 0) {
      sections.push(`═══ BRAND VISUAL ASSETS — USE THESE AS STYLE REFERENCE ═══\nThe following are AI analyses of this brand's actual photos. Use them to understand the real visual world of this brand — spaces, products, people, colors, mood.\n\n${analyzed.join('\n\n')}`)
    }
  }

  return sections.join('\n\n')
}

/**
 * Returns public URLs for brand images to pass as vision inputs to Claude.
 * Limited to 4 to avoid excessive token usage.
 */
export function getBrandImageUrls(brand: Record<string, any>): string[] {
  if (!Array.isArray(brand.brand_images)) return []
  return brand.brand_images
    .filter((img: any) => img.url)
    .slice(0, 4)
    .map((img: any) => img.url)
}

// ─────────────────────────────────────────────────────────────────────────────
// BRAND HOOKS — mandatory execution checklist injected into every generation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns a tightly scoped "brand signature" block with explicit MUST/FORBIDDEN language.
 * Injected into the user prompt (not system prompt) so it sits at the top of Claude's
 * "current task" context when writing. The DNA card provides background; this forces execution.
 */
export function buildBrandHooks(brand: Record<string, any>, platform: string): string {
  const lines: string[] = ['═══ BRAND SIGNATURE — EXECUTE THESE IN THIS OUTPUT ═══']

  // Opening hooks — drawn from CTAs and learned preferences
  const hooks: string[] = []
  if (brand.cta_preferences?.length > 0) {
    hooks.push(...brand.cta_preferences.slice(0, 2))
  }
  if (brand.learned_preferences) {
    // Extract first two hook-style rules from learned preferences (lines starting with common patterns)
    const pLines = brand.learned_preferences.split('\n').filter((l: string) => l.trim())
    const hookLines = pLines.filter((l: string) =>
      /open|hook|start|begin|lead|first/i.test(l)
    ).slice(0, 2)
    hooks.push(...hookLines)
  }
  if (hooks.length > 0) {
    lines.push(`\nHOOKS — choose one to open the caption (adapt to this post's context):`)
    hooks.slice(0, 3).forEach((h: string) => lines.push(`  • ${h}`))
  }

  // Brand vocabulary — native words to weave in
  if (brand.platform_notes?.trim()) {
    // Pull distinct vocabulary hints from platform_notes (first 300 chars to keep it tight)
    lines.push(`\nBRAND VOCABULARY — weave naturally, do not list them:\n  ${brand.platform_notes.slice(0, 300)}`)
  }

  // Visual anchor — color + style, mandatory in image_prompt
  const colorToning = hexToPhotographicToning(brand.primary_color)
  const visualStyle = brand.visual_style || ''
  if (colorToning || visualStyle) {
    lines.push(`\nIMAGE PROMPT MUST INCLUDE:`)
    if (colorToning) lines.push(`  Color/toning: ${colorToning}`)
    if (visualStyle) lines.push(`  Visual style: ${visualStyle}`)
  }

  // Hard blocks — absolute forbids
  const forbids: string[] = []
  if (brand.words_to_avoid?.length > 0) forbids.push(`words: ${brand.words_to_avoid.join(', ')}`)
  if (brand.forbidden_topics?.length > 0) forbids.push(`topics: ${brand.forbidden_topics.join(', ')}`)
  if (forbids.length > 0) {
    lines.push(`\nFORBIDDEN — do not include under any circumstances:\n  ${forbids.join(' | ')}`)
  }

  return lines.join('\n')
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
${content_type === 'story' ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STORY COMPOSITION RULES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• FORMAT: Vertical 9:16 — the image fills the entire phone screen. Never square, never landscape.
• SAFE ZONES (subject placement only): Position the hero subject in the central 60% of the frame. The top 20% and bottom 25% will have UI chrome overlaid by Instagram — so do NOT place critical subject matter there.
• SUBJECT PLACEMENT: Center or lower-center. The visual hierarchy must read correctly on a vertically held phone, not a desktop.
• ONE MESSAGE: Stories are consumed in 1-2 seconds. The image prompt must communicate ONE thing powerfully, not three things weakly.
• CAPTION: 1-2 lines maximum. Conversational, direct. No opening pleasantries. The image does the heavy lifting.
• HASHTAGS: 1-3 at most — or none. Story hashtags are hidden by default; they're a discoverability tool, not a decoration.
• CTA: One clear, frictionless action. "Tap the link" / "Reply with a question" / "Swipe up" / "Save this". One CTA only.
• NO FEED RECYCLING: Do not write a story that looks like a repurposed feed post. Stories feel spontaneous, behind-the-scenes, or time-limited.

CRITICAL — HOW TO WRITE image_prompt FOR STORIES:
The image_prompt is sent directly to an AI IMAGE GENERATOR, not to a graphic designer. It must describe a PHOTOGRAPH, not a layout. NEVER write zone-dividing language like "upper 30% reserved for text", "deliberate black band at top", "bottom zone for CTA", or any frame-partitioning instruction. The image generator will create literal black bars instead of a natural scene.

Instead: describe a full, integrated photographic composition where the subject fills the 9:16 frame naturally. Environmental context (dark background, atmospheric depth, negative space from bokeh, sky, surface) provides natural breathing room at the top and bottom — this is compositional, not architectural. The result must look like a real photograph, not a divided template.

WRONG image_prompt: "LAYOUT: upper 30% deep black negative space for text overlay. Hero subject fills central 55%. Bottom 15% dark zone for CTA."
RIGHT image_prompt: "Extreme close-up of [subject] against a matte black background, subject centered vertically with dramatic side lighting, dark tones above and below receding naturally into shadow, vertical 9:16, cinematic food photography."` : ''}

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
// BRIEF REVISION PROMPT BUILDER
// Used by /api/content/items/[id]/revise-brief.
// Takes a calendar item's original brief + reviewer feedback and produces a
// fresh brief grounded in the brand DNA. The output stays in the same calendar
// slot — same scheduled_at, platform, content_type — but the title, direction,
// and rationale are rewritten to address the feedback.
// ─────────────────────────────────────────────────────────────────────────────

export function buildBriefRevisionPrompt(
  current: {
    title: string
    direction: string
    rationale: string
    pillar: string
    platform: string
    content_type: string
    scheduled_at?: string | null
  },
  reviewerNotes: string,
  brand: Record<string, any>,
): { system: string; user: string } {
  const dnaCard = buildBrandDNACard(brand)
  const reviewerLabel = 'reviewer'

  const system = `You are a senior content strategist revising a single calendar brief based on ${reviewerLabel} feedback.

You will be given:
1. The brand brief (BRAND BRIEF section)
2. The current draft brief for this calendar slot (CURRENT BRIEF)
3. The reviewer's feedback (REVISION NOTES)

Your job is to rewrite the brief so that it directly addresses the feedback, while still:
- Staying inside this brand's voice, pillars, and constraints
- Keeping the same platform, content type, and scheduled date
- Producing something concrete enough that a copywriter and image generator can execute it without re-asking

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dnaCard}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
WRITING STANDARDS FOR THE NEW BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• title: 5-10 words, internal label, scannable in a calendar grid
• direction: 60-120 words. A creative brief — what to make, why, the angle, the visual feel. Specific, not generic. Should give the copywriter and image generator enough to act without further questions.
• rationale: 1-2 sentences explaining why THIS post belongs in this brand's month strategy. Connects the brief back to the brand's content pillars or audience needs.

CRITICAL OUTPUT RULE: Respond with ONLY a valid JSON object. No prose. No markdown. No code fences.

{
  "title": "...",
  "direction": "...",
  "rationale": "..."
}`

  const user = `CURRENT BRIEF
Platform: ${current.platform}
Content type: ${current.content_type}
Pillar: ${current.pillar || '—'}
${current.scheduled_at ? `Scheduled: ${current.scheduled_at}` : ''}

Title: ${current.title || '(none)'}

Direction:
${current.direction || '(none)'}

Rationale:
${current.rationale || '(none)'}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
REVISION NOTES FROM ${reviewerLabel.toUpperCase()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${reviewerNotes}

Rewrite the brief addressing this feedback. Output JSON only.`

  return { system, user }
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
  platform: Platform = 'instagram',
): string {
  const dnaCard = buildBrandDNACard(brand)
  const visualMoodBoard = buildVisualMoodBoard(brand)

  const primaryTone = hexToPhotographicToning(brand.primary_color)
  const secondaryTone = brand.secondary_color ? hexToPhotographicToning(brand.secondary_color) : ''
  const colorNote = [primaryTone, secondaryTone].filter(Boolean).join(' paired with ')

  const directionBlock = direction
    ? `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nCREATIVE BRIEF\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${direction}${pillar ? `\nContent pillar: ${pillar}` : ''}\n\nThe brief tells you the WHAT. The brand tells you the HOW. Execute the brief through the lens of this brand's specific voice and visual identity.`
    : pillar ? `\nContent pillar: ${pillar}` : ''

  const platformName = platform.charAt(0).toUpperCase() + platform.slice(1)
  const platformRules = getPlatformRules(platform)
  const isTikTok = platform === 'tiktok'
  const imageFormat = isTikTok ? 'vertical 9:16' : 'square 1:1'
  const swipeNote = isTikTok
    ? 'TikTok carousels are swipe-driven photo posts. Each image must earn the next swipe. Casual, authentic energy. No corporate feel.'
    : ''

  return `You are a senior content strategist and visual director at a boutique agency. You design ${platformName} carousels that educate, stop the scroll, and drive genuine engagement. You have worked with this brand for months and know their voice deeply.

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
Each slide's image_prompt is a FULL PHOTOGRAPHER'S BRIEF (60–120 words). It will be sent directly to an AI image generator. The quality of the final image depends entirely on this.

You MUST include ALL of these in every slide prompt:
1. SUBJECT — exactly what is the focal element in this frame (a specific piece of furniture, a material, a person's hands, a detail shot — not "an interior")
2. SETTING — the exact environment grounded in this brand's world (describe the surfaces, architecture, props, textures — make it unambiguous what type of space this is)
3. LIGHTING — direction (side / overhead / back), quality (diffused / dramatic / soft), and source (window / skylight / lamp)
4. COLOR STORY — in photographic language from this brand's palette (e.g. "warm greige walls, natural linen, bleached oak — not hex codes")
5. COMPOSITION — framing (wide / mid / close-up / overhead), depth of field, what is sharp vs soft
6. MOOD — the emotional register a viewer should feel when they see this image
7. PHOTOGRAPHIC STYLE — architectural editorial / documentary / lifestyle / commercial
8. TECHNICAL REFERENCE — "shot on medium format", a photographer's name, or a visual style reference

RULES:
• Be LITERAL about the brand's industry. If this is an interior design brand, describe the actual room, the actual materials, the actual style being shown.
• Never write vague prompts like "modern interior" or "cozy space". Write "a Japandi-style living area inside a converted industrial nave — exposed steel beams painted matte black, polished concrete floor, a low-profile natural oak sofa with cream bouclé cushions, a single architectural pendant lamp casting warm directional light."
• The visual_series_anchor defines the SHARED WORLD (same space, same light quality, same style, same photographer). The slide image_prompt describes what is DIFFERENT and SPECIFIC about this particular frame.
• If the carousel compares multiple styles/options, each slide must clearly depict a DISTINCT and visually identifiable version of that style — not the same generic space with minor variation.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PLATFORM: ${platformName.toUpperCase()} · ${imageFormat.toUpperCase()} · ${slideCount} SLIDES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${platformRules}
${swipeNote}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CAROUSEL STRUCTURE — ${slideCount} SLIDES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• SLIDE 1 (Hook): Single powerful statement or intriguing question. Max 8 words. Must stop the scroll with zero context. The image should be the most visually arresting frame of the series.
• SLIDES 2–${slideCount - 1} (Value): Each teaches or reveals ONE idea. Progressive disclosure — each slide earns the next swipe. Each image should be visually distinct from the previous.
• SLIDE ${slideCount} (CTA): One clear action aligned with this brand's preferred CTAs. The image should feel like an invitation or conclusion.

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

The "visual_series_anchor" is the most important field — it anchors all ${slideCount} slides in the same photographic world. Write it as 3–4 very specific sentences covering:
(a) The EXACT type and description of the space/environment — name the architectural elements, surfaces, and materials specific to this brand's industry (not generic descriptions)
(b) The lighting character and source
(c) The color palette in photographic toning language
(d) The photographic style and a specific visual reference (photographer name or style period)

{
  "title": "carousel topic (internal label only)",
  "visual_series_anchor": "3-4 sentences: exact type of space with named architectural elements and materials, lighting character and source, color palette in photographic terms, photographic style with specific reference. This must be so precise that all slides look like stills from the same photo shoot.",
  "caption": "post caption max 280 chars — drives the first swipe",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
  "slides": [
    {
      "order": 1,
      "headline": "Hook headline max 8 words",
      "body": "1-2 supporting sentences or null",
      "image_prompt": "Full 60-120 word photographer's brief: specific subject in this frame, exact setting details grounded in this brand's world, lighting direction and quality, color story, composition and depth of field, mood, photographic style, technical reference. Be concrete and literal — describe exactly what should be in the image.",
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
  // Build a structured, self-contained photographer's brief for this single slide.
  // The series anchor establishes the shared world; the slide prompt adds what is
  // specific and different about this frame. Together they form a complete brief.

  const brandColorNote = hexToPhotographicToning(brand.primary_color)
  const lightingNote = inferLightingFromStyle(brand.visual_style)
  const photoRef = inferPhotographicReference(brand)
  const industryNote = inferIndustryPhotographyConventions(
    brand.target_audience, brand.tagline, brand.mission
  )

  const lines: string[] = []

  // 1. Establish the shared photographic world from the series anchor
  if (seriesAnchor?.trim()) {
    lines.push(`PHOTOGRAPHIC WORLD (shared across all ${totalSlides} slides of this carousel):\n${seriesAnchor.trim()}`)
  }

  // 2. Describe the specific scene for this slide
  lines.push(`THIS FRAME (slide ${slideNumber} of ${totalSlides}):\n${slidePrompt.trim()}`)

  // 3. Brand visual identity enforcement
  const brandLines: string[] = []
  if (brandColorNote) brandLines.push(`Color grade: ${brandColorNote}`)
  if (lightingNote) brandLines.push(`Lighting: ${lightingNote}`)
  if (photoRef) brandLines.push(`Style reference: ${photoRef}`)
  if (industryNote) brandLines.push(`Industry conventions: ${industryNote}`)
  if (brandLines.length > 0) {
    lines.push(`BRAND VISUAL SIGNATURE:\n${brandLines.join('\n')}`)
  }

  // 4. Continuity and quality requirements
  lines.push(`CONTINUITY: This image must look like it belongs in the same editorial shoot as the other ${totalSlides - 1} slides. Same lighting direction and quality. Same color palette. Same grain and photographic style. A viewer scrolling the carousel must instantly feel these belong together.`)

  // Note: when reference images include a logo or brand text, the prompt
  // will reference them by image number — do not block logos/text here.
  lines.push('authentic brand photography, no watermarks, no collage borders, no multiple panels')

  return lines.join('\n\n')
}

// ─────────────────────────────────────────────────────────────────────────────
// REEL SHOT VIDEO PROMPT BUILDER
// For each individual video shot: anchors it to the shared visual world
// (visual_continuity_anchor) so all clips look like frames from the same shoot.
// Called by generate-video/route.ts before each fal.ai submission.
// Mirrors buildCarouselSlidePrompt — same principle for video.
// ─────────────────────────────────────────────────────────────────────────────

export function buildReelShotPrompt(
  shotPrompt: string,
  continuityAnchor: string,
  brand: Record<string, any>,
  shotNumber: number,
  totalShots: number,
  prevShotEndingBeat?: string,
  modelFamily?: 'veo' | 'kling' | 'seedance' | 'other',
): string {
  const lines: string[] = []

  if (continuityAnchor?.trim()) {
    lines.push(`VISUAL WORLD (shared across all ${totalShots} shots — never contradict this):\n${continuityAnchor.trim()}`)
  }

  lines.push(`THIS SHOT (${shotNumber} of ${totalShots}):\n${shotPrompt.trim()}`)

  if (prevShotEndingBeat?.trim()) {
    lines.push(`CONTINUITY CUE: The previous shot ended with — ${prevShotEndingBeat.trim()}. This shot should feel like a direct continuation of that moment, not a jump cut to a different world.`)
  }

  // Per-model cinematic enhancers (≤80 chars each to stay inside Veo's safe limit)
  const enhancers: string[] = []
  if (modelFamily === 'veo') {
    enhancers.push('cinematic, anamorphic lens, shallow depth of field, natural light, 35mm')
  } else if (modelFamily === 'kling') {
    enhancers.push('smooth camera motion, professional broadcast quality, fluid movement')
  } else if (modelFamily === 'seedance') {
    enhancers.push("director's shot, multi-angle reference, natural movement, editorial quality")
  }
  if (enhancers.length > 0) {
    lines.push(`CINEMATIC QUALITY: ${enhancers.join('. ')}`)
  }

  // Brand visual signature (kept concise to not bloat prompts)
  const colorNote = hexToPhotographicToning(brand.primary_color)
  const brandParts: string[] = []
  if (colorNote) brandParts.push(`Color: ${colorNote}`)
  const lightingNote = inferLightingFromStyle(brand.visual_style)
  if (lightingNote) brandParts.push(`Lighting: ${lightingNote}`)
  if (brandParts.length > 0) {
    lines.push(`BRAND SIGNATURE: ${brandParts.join('. ')}`)
  }

  lines.push('no watermarks, no text overlays, no stock footage aesthetic')

  return lines.join('\n\n')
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

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONTINUITY ENFORCEMENT — CRITICAL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Before writing any shots, define a "visual_continuity_anchor" — a 2-3 sentence description of the SINGLE WORLD that all clips will be filmed in. Think of it as the look of one continuous shoot:
• ONE location (or one very tight location family — e.g. "a traditional Neapolitan kitchen and its adjacent wood-fired oven alcove")
• ONE time of day and light quality (e.g. "golden late-afternoon sidelight through a single south-facing window")
• ONE color story (e.g. "warm terracotta, cream, and ash tones — no cool colors")
• ONE lens character (e.g. "50mm f/1.8, shallow depth of field, slight warm grain")

Every shot's visual_prompt MUST be a frame inside this world. A viewer should not be able to tell where one clip ends and the next begins — it should feel like a single shoot cut together.

Write the anchor first. Then write shot visual_prompts that are specific scenes inside it — never contradict it.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VIDEO SPECS: ${duration} seconds max · vertical 9:16 · voiceover-driven
HARD RULE: Total duration of all shots must add up to EXACTLY ${duration} seconds. Do not exceed it.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Structure for a ${duration}-second reel:
• HOOK (0–3s): The most compelling line in the whole script. Bold claim, unexpected question, or visceral image that makes stopping mandatory.
• SETUP (3–6s): Context that makes the hook make sense. No filler — this brand has no time to waste.
• VALUE (6–${ctaStart}s): The payoff — teach, demonstrate, or reveal. Earned through the hook. Every second counts.
• CTA (${ctaStart}s–end): One clear action. Low friction. Brand-appropriate. Do not add a shot after CTA.
Each shot should be 2–4 seconds. Use the minimum number of shots needed — do not pad.

THREE FIELDS — THREE DISTINCT JOBS (never mix them):
• visual_prompt  → Instructions for the camera/AI video generator. Scene, lighting, texture, camera move. NOT for reading aloud.
• spoken_line    → The exact words a voice actor speaks during this shot. Pure dialogue/narration. Nothing else.
• text_overlay   → Short text shown on screen (≤6 words). Can echo or diverge from spoken_line. null if no text.

SPOKEN_LINE RULES — THIS IS DIRECT TTS INPUT FOR AN EXPRESSIVE VOICE MODEL (ElevenLabs v3 / MiniMax):
• Write exactly as a professional voice actor would read it aloud. Nothing else.
• No timestamps, no shot labels, no camera directions, no scene descriptions, no stage notes.
• FORBIDDEN CHARACTERS in spoken_line: colon ":", semicolon ";", parentheses "(" and ")", slash "/". The TTS engine reads these as literal characters. Replace them:
  – Colon and semicolon → period "." or em-dash "—"
  – Parenthetical stage notes → DELETE them (use audio tags instead)
• ALWAYS finish each spoken_line with terminal punctuation: "." "!" "?" or "…"
• Short, punchy, natural. Contractions. Real speech rhythm. Max 240 characters per shot.
• Use "—" (em-dash) for a short pause beat. Use "…" for hesitation. These ARE rendered by the engine.
• null if the shot is silent (beauty shot, ambient sound only).
• Numbers, prices, abbreviations: write as spoken ("veinte por ciento", not "20%"; "uno coma cinco kilos", not "1.5 kg").

AUDIO PERFORMANCE TAGS — USE THEM:
The TTS engine renders inline performance directions written in square brackets, IN ENGLISH, anywhere inside spoken_line. Place a tag immediately before the words it should colour. Use sparingly (1–3 tags per shot max) — the voice actor knows what to do, you are only steering the emotional curve.

Allowed tags:
  [excited]   [energetic]   [happy]   [smiling]
  [warm]      [soft]        [gentle]   [intimate]
  [serious]   [authoritative]   [confident]   [matter-of-fact]
  [curious]   [surprised]   [playful]   [sarcastic]
  [whispers]  [sighs]   [laughs]   [chuckles]
  [pause]   [fast]   [slow]

For emphasis on a single word or short phrase, wrap it in **double asterisks**. The engine will read it slightly louder and longer.

GOOD spoken_line examples (Spanish marketing reel):
  "[excited] El momento en que el queso se funde... y todo cambia."
  "[warm] Llevamos veinte años en este barrio. **Veinte.**"
  "[curious] ¿Sabes qué hace especial a este plato? [pause] La masa madre de tres días."
  "[playful] Hoy te enseño un truco que **nadie** te ha contado. [whispers] De verdad, nadie."
  "[matter-of-fact] Reserva en bio. Mesa para dos, a las nueve."

BAD spoken_line examples (do not do this):
  "Cut to close-up of pizza. The cheese melts."           ← stage direction, not dialogue
  "[0:03] Slow-mo, queso fundiéndose."                    ← timestamp + visual note
  "Texto overlay: 'Reserva en bio'"                        ← overlay annotation
  "(excited voice) ¡Bienvenidos!"                          ← parenthetical, use [excited] instead
  "Ingredientes: harina, sal y agua."                      ← colon gets read aloud, use "Ingredientes — harina, sal y agua."
  "Dos opciones; las dos son perfectas."                   ← semicolon gets read aloud, use a period

HOW TO WRITE visual_prompt:
Same 8-element format — subject+action, setting+texture, lighting, color story, composition, mood, photographic/cinematic style, technical reference. Each shot visually distinct from the last. NEVER include audio tags or spoken text here.

OVERALL DELIVERY — choose ONE voice_performance for the entire reel:
• "energetic" — high-energy, fast cuts, food/lifestyle/events. Most marketing reels default here.
• "warm" — storytelling, hospitality, founder pieces, brand origin.
• "intimate" — close, almost whispered. Wellness, beauty, luxury, personal confession.
• "authoritative" — expert-led, finance, professional services, B2B.

Pick the one that matches THIS brand's voice and THIS reel's brief.

Also write a one-sentence voiceover_notes that captures the delivery intent in plain language. Example: "Spanish, fast-paced, food-vlogger energy, warm rounded vowels, never shouts." This is for the operator's ear, not the model.

CRITICAL OUTPUT RULE: Respond with ONLY a valid JSON object. No prose before or after.

{
  "visual_continuity_anchor": "2-3 sentences describing the single visual world all shots share — one location, one time of day + light, one color story, one lens character. This is the shared DNA every shot's visual_prompt must inherit.",
  "shots": [
    {
      "order": 1,
      "duration_seconds": 3,
      "visual_prompt": "Complete 8-element visual brief for the video clip generator — camera, lighting, color, texture, composition, movement. Every shot must be a scene INSIDE the visual_continuity_anchor world. Never contradicts it. Never contains dialogue.",
      "spoken_line": "Words spoken aloud with optional [tags] and **emphasis**, or null. NO colons, semicolons, or parentheticals.",
      "text_overlay": "Short on-screen text (≤6 words), or null"
    }
  ],
  "voice_performance": "energetic | warm | intimate | authoritative",
  "voiceover_notes": "One sentence in plain language describing the overall delivery intent — accent, pace, energy. For the operator, not the model.",
  "cinematic_directives": "Optional string. Camera transitions, editing rhythm, overall visual flow direction. For the operator and video editor only — never sent to TTS or video models.",
  "caption": "social media caption for this video",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
  "cover_image_prompt": "The single most striking frame from the entire video used as the social media thumbnail. Must be a frame INSIDE the visual_continuity_anchor world — same 8-element brief, same color story, same light. Must work as a standalone static image."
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

  // For stories: the dark top band is intentional composition for post-production text overlay —
  // blocking "text overlays" in the negative prompt would fight against the design.
  const textNote = content_type === 'story'
    ? 'authentic brand photography, not stock photo aesthetic, no watermarks, no burned-in text'
    : 'authentic brand photography, not stock photo aesthetic, no text overlays, no watermarks'
  parts.push(textNote)
  return parts.filter(Boolean).join('. ')
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANDED VIDEO PROMPT BUILDER
// For video and motion graphics — applies brand visual identity to motion/animation
// ─────────────────────────────────────────────────────────────────────────────

export function buildBrandedVideoPrompt(
  basePrompt: string,
  brand: Record<string, any>
): string {
  const parts: string[] = [basePrompt.trim()]

  // Apply visual mood board to video motion
  const moodBoard = buildVisualMoodBoard(brand)
  if (moodBoard && !basePrompt.toLowerCase().includes('lighting')) {
    parts.push(`Visual continuity: ${moodBoard}`)
  }

  // Color story
  const colorNote = hexToPhotographicToning(brand.primary_color)
  if (colorNote && !basePrompt.toLowerCase().includes('color') && !basePrompt.toLowerCase().includes('tone')) {
    parts.push(`Color grade: ${colorNote}`)
  }

  // Industry-specific conventions
  const industryRef = inferIndustryPhotographyConventions(
    brand.target_audience, brand.tagline, brand.mission
  )
  if (industryRef && !basePrompt.toLowerCase().includes('photography')) {
    parts.push(`Motion conventions: ${industryRef}`)
  }

  parts.push('authentic brand aesthetic, smooth natural motion, professional cinematography, no text overlays')
  return parts.filter(Boolean).join('. ')
}

// ─────────────────────────────────────────────────────────────────────────────
// LIGHTWEIGHT VIDEO SHOT HINT
// Used for individual shots in multi-shot reel generation.
// Claude's visual_prompt already encodes the full shot direction; we only need
// a minimal brand color/style suffix to keep visual coherence across clips.
// Kept deliberately short to stay within video model prompt length limits
// (Veo 3.1 is most restrictive at ~800 chars).
// ─────────────────────────────────────────────────────────────────────────────

export function buildVideoShotHint(brand: Record<string, any>): string {
  const parts: string[] = []

  const colorNote = hexToPhotographicToning(brand.primary_color)
  if (colorNote) parts.push(colorNote)

  if (brand.visual_style && typeof brand.visual_style === 'string') {
    const style = brand.visual_style.trim().slice(0, 60)
    if (style) parts.push(style)
  }

  parts.push('smooth natural motion, no text overlays, no watermarks')

  return parts.filter(Boolean).join('. ')
}

// ─────────────────────────────────────────────────────────────────────────────
// NEGATIVE PROMPT BUILDER
// Tells fal.ai what to avoid — kills the generic AI look
// ─────────────────────────────────────────────────────────────────────────────

export function buildNegativePrompt(brand: Record<string, any>): string {
  // Note: 'logo', 'text', 'letters' are intentionally excluded — when brand reference
  // images are passed to the model, explicit logo/text placement is desired and the
  // model uses the image_prompt to understand intent. Blocking via negative prompt
  // fights against the instruction and degrades output.
  const base = [
    'stock photo', 'generic', 'artificial lighting', 'studio backdrop',
    'white background', 'flat lighting', 'overprocessed', 'oversaturated',
    'HDR', 'instagram filter look', 'plastic', 'fake',
    'watermark', 'multiple panels', 'collage', 'border', 'frame within frame',
    'blurry', 'pixelated', 'low quality', 'distorted', 'ugly', 'deformed',
    'extra fingers', 'bad hands', 'bad anatomy',
    'over-posed', 'unnatural smile', 'forced expression',
  ]

  const combined = `${brand.target_audience || ''} ${brand.tagline || ''} ${brand.mission || ''} ${brand.industry || ''}`.toLowerCase()

  if (/(restaurant|food|café|cafe|pizza|culinary|bakery|cocina|restaurante)/i.test(combined)) {
    base.push(
      'fake plastic food', 'unappetizing', 'poorly lit food', 'dirty unintentional',
      'food styling that looks artificial', 'perfect symmetrical plating', 'over-garnished'
    )
  }
  if (/(fitness|gym|sport|athlete|deporte)/i.test(combined)) {
    base.push('cheesy stock athlete', 'fake effort', 'overly posed sports shot')
  }
  if (/(luxury|premium|lujo)/i.test(combined)) {
    base.push('cheap looking', 'cluttered', 'low budget')
  }
  if (/(interior|interioris|decoraci|diseño de interiores|reforma|real estate|property)/i.test(combined)) {
    base.push(
      'abandoned building', 'derelict space', 'industrial ruin', 'dirty walls',
      'unfinished construction', 'empty warehouse without styling',
      'clinical showroom', 'overly perfect staging', 'harsh flash lighting on interiors'
    )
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
  const combined = `${brand.target_audience || ''} ${brand.tagline || ''} ${brand.mission || ''} ${brand.visual_style || ''} ${brand.industry || ''}`.toLowerCase()

  if (/(restaurant|food|café|cafe|pizza|culinary|bakery|gastro|cocina|restaurante|pizzer)/i.test(combined)) {
    if (/moody|dark/i.test(combined)) {
      return 'food photography in the style of Marcus Nilsson — dark, textured, European editorial, dramatic light'
    }
    return 'food photography in the style of Gentl & Hyers — warm natural light, documentary authenticity, Italian culinary intimacy'
  }
  if (/(fitness|gym|athlete|sport|deporte)/i.test(combined)) return 'sports photography in the style of Platon — raw, intense, tight framing, human effort'
  if (/(luxury|premium|high-end|lujo)/i.test(combined)) return 'luxury editorial in the style of Mario Testino — aspirational, polished, elevated'
  if (/(wellness|yoga|mindfulness|bienestar)/i.test(combined)) return 'wellness photography in the style of Sarah Ryhanen — soft, meditative, natural'
  if (/(tech|startup|digital|software|saas)/i.test(combined)) return 'corporate editorial in the style of Stephan Zaubitzer — clean, conceptual, modern'
  if (/(beauty|cosmetics|skincare|belleza|cosmética)/i.test(combined)) return 'beauty photography in the style of Lachlan Bailey — luminous, honest, clean'
  if (/(interior|interioris|decoraci|diseño de interiores|reforma|mobiliario|amuebl|espacio|arquitectura|real estate|property|architecture)/i.test(combined)) {
    return 'interior and architectural photography in the style of Rory Gardiner and François Halard — precise natural light, human-scale compositions, materials and textures as protagonists, aspirational but liveable'
  }
  if (/(fashion|moda|ropa|clothing|retail)/i.test(combined)) return 'fashion editorial in the style of Juergen Teller — candid, colour-saturated, real moments over posed perfection'

  return 'commercial editorial photography — brand-appropriate, authentic, professional'
}

function inferIndustryPhotographyConventions(
  targetAudience: string,
  tagline: string,
  mission: string,
  industry?: string,
): string {
  const combined = `${targetAudience || ''} ${tagline || ''} ${mission || ''} ${industry || ''}`.toLowerCase()

  if (/(restaurant|food|café|cafe|pizza|culinary|bakery|pastry|cocina|restaurante|gastrono)/i.test(combined)) {
    return 'hero ingredient or process shots, steam and texture visible, imperfect rustic plating preferred over perfect symmetry, human hands in frame add authenticity, wood fire and char marks are beauty marks not flaws'
  }
  if (/(fitness|gym|workout|athlete|deporte)/i.test(combined)) {
    return 'motion blur or freeze-frame action, sweat and effort are aspirational, outdoor environments preferred, raw authentic exertion'
  }
  if (/(wellness|yoga|meditation|bienestar|meditaci)/i.test(combined)) {
    return 'breathing room in the frame, peaceful negative space, restful human subjects, natural materials and soft surfaces'
  }
  if (/(luxury|premium|high-end|lujo)/i.test(combined)) {
    return 'materials and craftsmanship in close detail, quality through texture and surface, restraint in composition, aspirational but never cold'
  }
  if (/(interior|interioris|decoraci|diseño de interiores|reforma|mobiliario|amuebl|espacio habitable|arquitectura de interior|real estate|property)/i.test(combined)) {
    return 'spaces photographed as aspirational but liveable — natural light is the hero, never flash or artificial studio lighting; materials and textures in close detail (fabric weave, stone grain, wood grain); human scale implied through furniture and objects; avoid clinical showroom feel — a cup of coffee on the table, a book left open, a throw casually placed tells the story better than a sterile perfect setup; wide shots establish the spatial story, detail shots earn the emotional texture'
  }
  if (/(architecture|arquitectura)/i.test(combined)) {
    return 'architectural photography — geometry and light as compositional elements, shadow lines as graphic design, human presence optional but grounding, exterior and interior equally important, golden-hour exterior shots are a signature'
  }
  if (/(retail|fashion|moda|clothing|ropa)/i.test(combined)) {
    return 'product as hero with lifestyle context, clean presentation, color story consistent with brand palette, aspirational context without artificiality'
  }

  return ''
}

function getPlatformFraming(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    'instagram_post': 'square 1:1 composition, Instagram feed optimized, subject with breathing room',
    'instagram_story': 'vertical 9:16 full-frame, hero subject centered in the middle of the frame, dark or atmospheric environment above and below the subject — natural photographic composition, not a layout with text zones',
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
    tiktok: `• Caption max 2,200 chars but only first ~85 chars visible before "more"
• 3-5 hashtags, mix niche community tags with trending ones
• Casual, authentic, conversational — sounds like a real person talking, not a brand
• Hook in the FIRST line — users decide to read in under 1 second
• Trend-aware but brand-consistent: reference cultural moments without losing identity
• No corporate speak — TikTok audience rejects inauthenticity instantly
• Direct engagement CTAs: ask questions, invite duets, prompt comments`,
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
    story: `Full-screen vertical Story (9:16 format). The visual carries the entire message — caption is secondary. image_prompt: describe a complete photographic scene in 9:16 vertical orientation with the hero subject filling the central portion of the frame naturally. Write as a photographer's brief — subject, setting, lighting, color, mood. Do NOT partition the frame into zones or describe text-reserved areas; the image generator creates photographs, not layouts. The image must hit instantly — Stories are consumed in under 2 seconds. Write a short, punchy caption (1-2 lines max) and a single direct CTA. No hashtag walls.`,
    reel: `Short-form video, 15 seconds maximum. Hook in first 2-3 seconds — bold claim or outcome. Voiceover natural when spoken aloud. Every second is earned.`,
    carousel: `Multi-slide. Slide 1 = scroll-stopping promise. Slides 2-4 = progressive value. Final slide = CTA. Each image_prompt must feel like a cohesive visual series.`,
    article: `LinkedIn long-form. Most interesting insight first. Scannable short paragraphs.`,
    newsletter: `Email. Subject line first priority. One main idea. Single CTA.`,
    ad: `Lead with most compelling benefit. Urgency or specificity in headline. Direct action CTA.`,
    video: `Every second earned. Hook → problem → solution → CTA. Written as spoken.`,
  }
  return guidance[content_type] || `Create compelling ${content_type} content.`
}

// ─────────────────────────────────────────────────────────────────────────────
// MODEL ROUTING & COST ESTIMATION
// Single source of truth — imported by all generation routes
// ─────────────────────────────────────────────────────────────────────────────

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
  if (content_type === 'article') return 'claude'
  if (is_hero) return 'claude'
  return 'deepseek'
}

export function estimateCost(
  model: 'claude' | 'deepseek',
  inputTokens: number,
  outputTokens: number,
): number {
  if (model === 'claude') return (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000
  return (inputTokens * 0.25 + outputTokens * 1.01) / 1_000_000
}

// ─────────────────────────────────────────────────────────────────────────────
// VALIDATION CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

export const VALID_PLATFORMS: readonly Platform[] = ['instagram', 'linkedin', 'tiktok', 'facebook'] as const
export const VALID_CONTENT_TYPES: readonly ContentType[] = ['post', 'reel', 'story', 'carousel', 'article', 'video'] as const