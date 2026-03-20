/**
 * src/lib/brand-prompt.ts
 *
 * Shared Brand DNA Card builder and image prompt enricher.
 * Used by every generation endpoint to ensure brand-consistent output.
 *
 * The quality of content this agency sells depends entirely on how well
 * these prompts communicate the brand to the AI. This is the differentiator.
 */

export type Platform = 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'
export type ContentType = 'post' | 'reel' | 'story' | 'newsletter' | 'ad' | 'article' | 'video' | 'carousel'

// ─────────────────────────────────────────────────────────────────────────────
// BRAND DNA CARD
// Converts a brand_profiles row into a rich, structured prompt section
// that makes Claude write like someone who truly knows the brand.
// ─────────────────────────────────────────────────────────────────────────────

export function buildBrandDNACard(brand: Record<string, any>): string {
  const sections: string[] = []

  // ── IDENTITY ──
  const identityLines: string[] = []
  if (brand.tagline) identityLines.push(`Tagline: "${brand.tagline}"`)
  if (brand.mission) identityLines.push(`Mission & values: ${brand.mission}`)
  if (identityLines.length > 0) {
    sections.push(`═══ BRAND IDENTITY ═══\n${identityLines.join('\n')}`)
  }

  // ── TARGET AUDIENCE ──
  if (brand.target_audience) {
    sections.push(`═══ TARGET AUDIENCE ═══\n${brand.target_audience}`)
  }

  // ── BRAND VOICE ──
  const voiceLines: string[] = []
  if (brand.brand_voice?.length > 0) {
    voiceLines.push(`Voice adjectives: ${brand.brand_voice.join(', ')}`)
    // Translate adjectives into writing guidance
    const voiceGuidance = translateVoiceToGuidance(brand.brand_voice)
    if (voiceGuidance) voiceLines.push(`What this means in practice: ${voiceGuidance}`)
  }
  if (brand.platform_notes) {
    voiceLines.push(`Platform-specific tone notes: ${brand.platform_notes}`)
  }
  if (voiceLines.length > 0) {
    sections.push(`═══ BRAND VOICE & TONE ═══\n${voiceLines.join('\n')}`)
  }

  // ── CONTENT PILLARS ──
  if (brand.content_pillars?.length > 0) {
    const pillars = brand.content_pillars
      .map((p: string, i: number) => `  ${i + 1}. ${p}`)
      .join('\n')
    sections.push(`═══ CONTENT PILLARS (topics this brand talks about) ═══\n${pillars}`)
  }

  // ── VISUAL IDENTITY ──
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

  // ── CTAs ──
  if (brand.cta_preferences?.length > 0) {
    sections.push(`═══ PREFERRED CALLS TO ACTION ═══\n${brand.cta_preferences.map((c: string) => `  • ${c}`).join('\n')}`)
  }

  // ── HARD CONSTRAINTS ──
  const constraintLines: string[] = []
  if (brand.words_to_avoid?.length > 0) {
    constraintLines.push(`NEVER use these words: ${brand.words_to_avoid.join(', ')}`)
  }
  if (brand.forbidden_topics?.length > 0) {
    constraintLines.push(`NEVER mention these topics: ${brand.forbidden_topics.join(', ')}`)
  }
  if (constraintLines.length > 0) {
    sections.push(`═══ HARD CONSTRAINTS — NON-NEGOTIABLE ═══\n${constraintLines.join('\n')}`)
  }

  // ── COMPETITOR REFERENCE ──
  if (brand.competitors?.length > 0) {
    sections.push(`═══ COMPETITOR ACCOUNTS (tone reference only — never copy) ═══\n${brand.competitors.join(', ')}`)
  }

  // ── FEW-SHOT APPROVED EXAMPLES ──
  // This is the most powerful section — real approved content teaches the AI the brand's actual voice
  if (brand.approved_examples?.length > 0) {
    const examples = (brand.approved_examples as any[]).slice(0, 3)
    const examplesText = examples.map((ex: any, i: number) => {
      const caption = ex.caption || ex
      const platform = ex.platform ? ` [${ex.platform}]` : ''
      return `  Example ${i + 1}${platform}:\n  "${String(caption).slice(0, 280)}"`
    }).join('\n\n')
    sections.push(`═══ APPROVED CONTENT EXAMPLES — MATCH THIS EXACT STYLE ═══\nThese posts were approved for this brand. Internalize their voice, rhythm, and structure:\n\n${examplesText}`)
  }

  // ── LEARNED PREFERENCES ──
  // Extracted by Claude from approval history — grows smarter over time
  if (brand.learned_preferences) {
    sections.push(`═══ LEARNED BRAND WRITING RULES (extracted from approval history) ═══\n${brand.learned_preferences}`)
  }

  return sections.join('\n\n')
}

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT BUILDER
// Wraps the Brand DNA Card with role framing, platform rules, and output spec
// ─────────────────────────────────────────────────────────────────────────────

export function buildSystemPrompt(
  brand: Record<string, any>,
  platform: Platform,
  content_type: ContentType
): string {
  const dnaCard = buildBrandDNACard(brand)
  const platformRules = getPlatformRules(platform)
  const contentTypeGuidance = getContentTypeGuidance(content_type)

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
WRITING STANDARDS — READ CAREFULLY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Write AS this brand, not ABOUT this brand
• Every sentence should feel like it could only come from this specific brand
• Never use filler openers: "In today's world", "Are you ready to", "We're excited to share", "Game changer", "Dive in", "It's no secret"
• No generic marketing speak — write like a real human from this brand
• The hook must be specific, not vague. Make it impossible to scroll past.
• Image prompts must ACTIVELY reflect the brand's visual identity: their colors, aesthetic, style. Do not write a generic scene.

CRITICAL OUTPUT RULE: Your response must be ONLY a valid JSON object. No text before or after. No explanation. No markdown. No code blocks. Just the raw JSON object starting with { and ending with }.`
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANDED IMAGE PROMPT BUILDER
// Takes Claude's image_prompt and layers full brand visual identity on top
// before it reaches fal.ai. This is what makes images feel on-brand.
// ─────────────────────────────────────────────────────────────────────────────

export function buildBrandedImagePrompt(
  basePrompt: string,
  brand: Record<string, any>,
  platform: string,
  content_type: string
): string {
  const parts: string[] = [basePrompt]

  // ── Visual Style ──
  if (brand.visual_style) {
    const styleExpansion = expandVisualStyle(brand.visual_style)
    parts.push(styleExpansion)
  }

  // ── Color Palette ──
  const colorParts: string[] = []
  if (brand.primary_color && brand.primary_color !== '#000000') {
    colorParts.push(`dominant color palette toned to ${brand.primary_color}`)
  }
  if (brand.secondary_color && brand.secondary_color !== '#ffffff') {
    colorParts.push(`accent tones of ${brand.secondary_color}`)
  }
  if (colorParts.length > 0) {
    parts.push(`cohesive ${colorParts.join(' with ')}`)
  }

  // ── Platform Composition ──
  const composition = getImageComposition(platform, content_type)
  if (composition) parts.push(composition)

  // ── Industry Context from Audience ──
  const industryStyle = inferIndustryAesthetic(brand.target_audience, brand.tagline, brand.mission)
  if (industryStyle) parts.push(industryStyle)

  // ── Quality Finishers ──
  parts.push('professional quality')
  parts.push('shot for commercial social media use')
  parts.push('no text overlays, no watermarks')

  return parts.filter(Boolean).join(', ')
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function translateVoiceToGuidance(adjectives: string[]): string {
  const map: Record<string, string> = {
    'professional': 'precise language, no slang, structured sentences',
    'friendly': 'conversational tone, contractions OK, warm closings',
    'bold': 'short punchy sentences, direct statements, strong verbs',
    'warm': 'empathetic language, personal anecdotes welcomed, inclusive "we"',
    'playful': 'wordplay welcome, exclamation points OK, light humor',
    'authoritative': 'data-backed claims, confident assertions, no hedging',
    'inspiring': 'aspirational language, future-focused, emotional resonance',
    'minimalist': 'short sentences, no fluff, every word must earn its place',
    'educational': 'teach-not-sell approach, clear explanations, logical flow',
    'casual': 'lowercase OK, contractions, speaks like a friend not a brand',
  }
  
  const guidance = adjectives
    .map(adj => map[adj.toLowerCase()])
    .filter(Boolean)
  
  return guidance.join('; ')
}

function hexToMoodDescription(hex: string): string {
  // Parse the hex to understand the color family
  const h = hex.replace('#', '')
  if (h.length !== 6) return hex
  
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  
  // Determine dominant channel
  const max = Math.max(r, g, b)
  const brightness = (r + g + b) / 3

  if (brightness > 220) return 'light, airy, clean'
  if (brightness < 40) return 'dark, dramatic, sophisticated'
  
  if (max === r && r > 150 && g < 100) return 'warm red tones, energetic, passionate'
  if (max === r && r > 150 && g > 100 && g < 180) return 'warm orange tones, vibrant, approachable'
  if (max === r && max === g && r > 150) return 'golden yellow tones, optimistic, bright'
  if (max === g && g > 120) return 'green tones, natural, fresh, growth'
  if (max === b && b > 120 && r < 100) return 'blue tones, trustworthy, calm, professional'
  if (max === r && max === b && g < 100) return 'purple tones, creative, premium, luxurious'
  if (r > 150 && g > 100 && b > 80 && Math.abs(r - g) < 40) return 'warm earthy tones, grounded, authentic'
  
  return `${hex} color tone`
}

function expandVisualStyle(style: string): string {
  const map: Record<string, string> = {
    'Clean & minimal': 'minimalist composition, generous white space, uncluttered frame, contemporary design aesthetic, intentional negative space',
    'Bold & vibrant': 'high-contrast bold composition, saturated colors, dynamic energy, eye-catching visual impact, strong graphic elements',
    'Dark & moody': 'dramatic cinematic lighting, deep shadows with selective highlights, moody atmospheric depth, editorial photography style',
    'Natural & warm': 'soft natural golden hour light, organic textures, warm color grading, authentic candid feel, earthy tones',
    'Corporate & polished': 'clean professional environment, sharp precise focus, polished commercial finish, business-appropriate setting',
    'Artistic & creative': 'creative unexpected composition, artistic visual storytelling, unique perspective, expressive use of color and form',
  }
  return map[style] || style
}

function getPlatformRules(platform: Platform): string {
  const rules: Record<string, string> = {
    instagram: `• Hook must land in the first line — users see only ~125 characters before "more"
• Use intentional line breaks for readability — short paragraphs, not walls of text
• 5-10 hashtags maximum (niche hashtags > generic ones)
• Emojis are appropriate if the brand voice allows — use sparingly to punctuate, not decorate
• Captions can be long for storytelling (carousels) or ultra-short for product posts
• The image_prompt must create something that stops the scroll in a visual-first feed`,

    linkedin: `• Professional register at all times — no emoji storms, no excessive punctuation
• 3-5 hashtags maximum, industry-relevant
• Thought leadership framing: insights, opinions, lessons — not just announcements
• First line must hook professionals who are scrolling quickly
• Longer form performs well: break ideas into scannable short paragraphs
• Personal voice outperforms corporate speak — write as a person, not a press release
• No "I'm excited to announce" — show the value immediately`,

    tiktok: `• Caption is secondary — the visual hook IS the content
• Ultra-short captions, casual language, native platform vocabulary
• 3-5 targeted hashtags including niche community tags
• Script (for reels) must hook in the FIRST 2 SECONDS or viewers scroll
• Young-skewing: conversational, unfiltered, authentic over polished`,

    facebook: `• Conversational community-oriented tone
• Medium length captions work best — not too short, not essay length
• Questions drive comments — end with a genuine question when appropriate
• Local and personal angles resonate strongly
• 2-3 hashtags or none at all`,

    twitter: `• 280 characters — brutal economy of words
• Hooks must work as standalone statements
• Hashtags: 1-2 maximum
• Opinions and takes perform better than announcements`,

    email: `• Subject line is everything — write 3 options, pick the most specific
• Preview text (first 90 chars) must reinforce subject line
• Single clear CTA per email
• Personal, direct tone — reader should feel they're the only recipient`,
  }
  return rules[platform] || `Write natively for ${platform}.`
}

function getContentTypeGuidance(content_type: ContentType): string {
  const guidance: Record<string, string> = {
    post: `Single image post. Hook → value/story → CTA. The image_prompt must describe something visually arresting that directly supports the caption's message. Never generic stock photo energy.`,

    story: `Story format. Caption is minimal — the visual carries the message. Image_prompt should describe something that works as a full-screen vertical visual. Text overlay space needed (center safe zone).`,

    reel: `Short-form video script. Hook grabs attention in the first 2-3 seconds — state the outcome or make a bold claim. Body delivers the value fast. CTA at the end. Voiceover should sound natural when spoken aloud, not read.`,

    carousel: `Multi-slide educational or storytelling format. Slide 1 = scroll-stopping hook promise. Slides 2-4 = deliver the value progressively (each slide must earn the swipe). Final slide = CTA. Each slide needs its own image_prompt that works as part of a cohesive visual series.`,

    article: `LinkedIn long-form. Open with the most interesting insight, not context-setting. Use subheadings. Short paragraphs. End with a clear perspective or actionable takeaway.`,

    newsletter: `Email newsletter. Subject line is the #1 priority. Write it like a friend would, not a marketer. One main idea, delivered clearly, with a single CTA.`,

    ad: `Paid ad copy. Lead with the most compelling benefit, not a feature. Urgency or specificity in the headline. CTA must be direct action-oriented.`,

    video: `Video script. Treat every second as earned. Hook → problem → solution → social proof → CTA. Write it as it will be spoken, not as it reads.`,
  }
  return guidance[content_type] || `Create compelling ${content_type} content.`
}

function getImageComposition(platform: string, content_type: string): string {
  const key = `${platform}_${content_type}`
  const map: Record<string, string> = {
    'instagram_post': 'square 1:1 composition, centered subject with room to breathe, Instagram feed-optimized framing',
    'instagram_story': 'vertical 9:16 format, main subject centered with clear space at top third and bottom third for text overlays',
    'instagram_reel': 'vertical 9:16 format, dynamic energetic composition, motion-implied or action moment',
    'instagram_carousel': 'square 1:1 format, part of a cohesive visual series, consistent lighting and color treatment across slides',
    'linkedin_post': 'landscape 16:9 or 4:3, professional or office context appropriate, clean business aesthetic',
    'tiktok_video': 'vertical 9:16, energetic youthful composition, bright and engaging',
    'facebook_post': 'landscape 4:3 or square, approachable community feel, warm and inviting',
    'facebook_story': 'vertical 9:16, casual and personal feel',
  }
  return map[key] || ''
}

function inferIndustryAesthetic(
  targetAudience: string,
  tagline: string,
  mission: string
): string {
  const combined = `${targetAudience || ''} ${tagline || ''} ${mission || ''}`.toLowerCase()

  if (/(restaurant|food|café|cafe|gastro|chef|menu|dining|culinary|bakery|pastry)/i.test(combined)) {
    return 'food photography styling, appetizing plating, hero product shot, restaurant ambiance lighting'
  }
  if (/(fitness|gym|workout|training|athlete|sport|health coach|personal trainer)/i.test(combined)) {
    return 'active lifestyle photography, motion energy, aspirational athletic aesthetic, natural body movement'
  }
  if (/(wellness|yoga|meditation|mindfulness|holistic|spa|retreat)/i.test(combined)) {
    return 'serene calm atmosphere, soft diffused natural light, peaceful environment, wellness aesthetic'
  }
  if (/(luxury|premium|high-end|exclusive|prestige|bespoke)/i.test(combined)) {
    return 'luxury photography aesthetic, premium materials, aspirational lifestyle context, editorial fashion quality'
  }
  if (/(legal|law firm|solicitor|attorney|clinic|medical|healthcare|doctor)/i.test(combined)) {
    return 'professional trust-inspiring setting, clean authoritative environment, sophisticated and credible'
  }
  if (/(real estate|property|interior|architecture|home|design)/i.test(combined)) {
    return 'architectural photography quality, beautiful interior or exterior, aspirational living spaces'
  }
  if (/(tech|software|saas|startup|digital|app|platform)/i.test(combined)) {
    return 'clean tech aesthetic, modern minimalist, digital-forward visual language, innovation-suggesting environment'
  }
  if (/(beauty|cosmetics|skincare|aesthetic|salon|makeup)/i.test(combined)) {
    return 'beauty campaign photography, clean flatlay or portrait, aspirational self-care aesthetic, soft luxury feel'
  }
  if (/(education|school|university|course|coaching|training program)/i.test(combined)) {
    return 'knowledge and growth visual metaphors, bright and focused environment, professional learning context'
  }
  if (/(retail|boutique|shop|store|fashion|clothing|accessories)/i.test(combined)) {
    return 'commercial product photography, styled flatlay or model shot, clean retail aesthetic'
  }

  return ''
}