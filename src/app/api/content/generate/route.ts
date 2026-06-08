import { createServiceClient } from '@/lib/supabase-server'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { buildSystemPrompt, buildBrandDNACard, estimateCost, getBrandImageUrls, buildBrandHooks, VALID_PLATFORMS, VALID_CONTENT_TYPES, type Platform, type ContentType } from '@/lib/brand-prompt'
import { routeTextModel, type RoutingContext } from '@/lib/model-router'
import { TIER_CONFIG, isValidTier, type Tier } from '@/lib/tier-config'
import { parseBody, ContentGenerateSchema } from '@/lib/validate'
import { verifyOperatorAccess } from '@/lib/publish-auth'

export const maxDuration = 60

const rateLimitMap = new Map<string, { count: number; reset: number }>()
const RATE_LIMIT = 20
const RATE_WINDOW = 60_000

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(ip)
  if (!entry || now > entry.reset) {
    rateLimitMap.set(ip, { count: 1, reset: now + RATE_WINDOW })
    return true
  }
  if (entry.count >= RATE_LIMIT) return false
  entry.count++
  return true
}

function getSupabase() { return createServiceClient() }

interface BrandAssetInfo {
  id: string
  url: string
  tags: string[]
  description: string | null
  is_default: boolean
}

function buildUserPrompt(
  platform: Platform,
  content_type: ContentType,
  pillar: string,
  direction: string,
  hasReferenceImages = false,
  brandAssets: BrandAssetInfo[] = [],
  revisionNotes = ''
): string {
  const parts: string[] = []

  parts.push(`Create a ${content_type} for ${platform}.`)

  if (pillar) parts.push(`Content pillar: ${pillar}.`)

  if (revisionNotes) {
    parts.push(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nREVISION INSTRUCTIONS — THIS IS A REVISED VERSION\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nThe previous version was rejected. You MUST address ALL of the following feedback in your new output:\n\n${revisionNotes}\n\nDo not produce content that ignores any of these points.`)
  }

  if (brandAssets.length > 0) {
    // All picked reference images are passed to the image generation model as a numbered list.
    // The model receives them as image_urls[0], image_urls[1], etc. in the same order shown here.
    // The image_prompt must reference each image by its number so the model understands its role.
    const numberedLines = brandAssets.map((a, i) => {
      const tag = (a.tags[0] || 'image').toUpperCase()
      const desc = a.description ? ` — ${a.description.slice(0, 120)}` : ''
      return `  Image ${i + 1}: [${tag}]${desc}`
    }).join('\n')

    parts.push(`\nBRAND REFERENCE IMAGES — All of these are sent to the image generation model in this exact order:\n${numberedLines}\n\nCOMPOSITING MODE: The model generates a BRAND NEW scene by blending these references according to your image_prompt instructions. Do NOT describe editing or modifying any single image. For each numbered image, decide the role and placement that best serves this specific campaign — there is no fixed convention. A logo might be hero typography on one campaign and a subtle corner mark on another. A product image might be the entire frame or one element of a larger scene. Reference each image by its number and describe concretely how it appears in the final composition (placement, scale, treatment). The final output must be an autonomous, professional image — not a modification of any single reference.`)
  } else if (hasReferenceImages) {
    parts.push(`\nIMPORTANT: Reference images are attached above. These are the actual visual subject for this post. Analyze them carefully — describe what you see in them when writing the image_prompt, and base the caption on what is actually shown. The image_prompt should guide generating a similar image with the same mood, composition, and visual character.`)
  }

  if (direction) {
    parts.push(`\nExecute this creative brief through the lens of this brand's specific voice, visual identity, and approved style. The brief gives you the subject and angle — bring it to life the way THIS brand uniquely would:\n${direction}`)
  }

  // Add content-type specific JSON format reminder
  if (content_type === 'carousel') {
    parts.push(`\nReturn exactly 5 slides. JSON format:
{
  "caption": "post caption (max 300 chars)",
  "hashtags": ["tag1", "tag2", "tag3"],
  "pillar": "pillar name",
  "visual_series_anchor": "2-3 sentences describing the shared visual world for ALL 5 slides: the environment/setting, lighting character, color palette, and photographic style. Every slide's image must inherit this.",
  "slides": [
    { "slide_number": 1, "headline": "Hook headline", "body": "1-2 sentences", "image_prompt": "What is UNIQUE about THIS slide only — subject, action, specific detail. The visual_series_anchor defines the shared world; this describes what differs per frame." },
    { "slide_number": 2, "headline": "Slide 2", "body": "1-2 sentences", "image_prompt": "slide-specific detail only" },
    { "slide_number": 3, "headline": "Slide 3", "body": "1-2 sentences", "image_prompt": "slide-specific detail only" },
    { "slide_number": 4, "headline": "Slide 4", "body": "1-2 sentences", "image_prompt": "slide-specific detail only" },
    { "slide_number": 5, "headline": "CTA slide", "body": "Call to action", "image_prompt": "slide-specific detail only" }
  ]
}`)
  } else if (content_type === 'story') {
    parts.push(`\nReturn JSON format:
{
  "caption": "1-2 lines max — direct, conversational, no opening pleasantries",
  "hashtags": ["tag1"],
  "image_prompt": "A full creative brief for the image generator, 9:16 vertical. Describe whatever this campaign needs — a clean photograph, a typographic hook on the image, a logo placed somewhere intentional, a layered composite using the numbered brand references, or any combination. If text belongs in the image, describe it concretely: what it says, the typographic style, scale, placement, how it interacts with the scene. If reference images are listed, decide each one's role and placement. Cover subject, setting, lighting, color story, composition, mood, photographic/visual style, and a technical reference.",
  "text_overlay": "Optional companion text the design team should be aware of (e.g. for a sticker/overlay layer added after generation), or null if the hook is already inside image_prompt.",
  "cta": "Single direct action — e.g. 'Tap the link in bio' / 'Reply with a question' / 'Save this'. One CTA only.",
  "pillar": "content pillar name"
}`)
  } else if (content_type === 'reel') {
    parts.push(`\nReturn JSON format:
{
  "caption": "post caption",
  "hashtags": ["tag1", "tag2"],
  "image_prompt": "thumbnail/cover image — brand-aligned visual",
  "pillar": "pillar name",
  "script": {
    "hook": "Opening line (first 2-3 seconds) — must be impossible to skip",
    "body": "Main content",
    "cta": "Closing call to action",
    "voiceover_notes": "Tone and delivery guidance for the voice artist"
  }
}`)
  } else {
    parts.push(`\nReturn JSON format:
{
  "caption": "full caption text",
  "hashtags": ["tag1", "tag2", "tag3"],
  "image_prompt": "detailed, brand-specific visual description for image generation — reference brand colors, style, aesthetic explicitly",
  "text_overlay": null,
  "pillar": "content pillar name"
}

text_overlay: Leave as null unless the brief or revision note explicitly asks for a specific phrase, label, or hook to appear ON the image as a graphic/typographic element (e.g. 'Desliza para añadir...', 'NEW', a tagline). If so, set it to that exact text string.`)
  }

  return parts.join(' ')
}

function extractJSON(text: string): any {
  // Remove markdown code blocks
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  // Try direct parse
  try { return JSON.parse(clean) } catch {}
  // Find the outermost JSON object
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found in response')
}

/**
 * Fetches an image URL and returns it as a base64 block for Claude's vision API.
 * Returns null on any failure (non-fatal — generation continues without the image).
 */
async function fetchImageAsBase64(url: string): Promise<{ data: string; media_type: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || 'image/jpeg'
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowed.includes(contentType.split(';')[0].trim())) return null
    const buffer = Buffer.from(await res.arrayBuffer())
    if (buffer.length > 5 * 1024 * 1024) return null // skip >5MB
    return { data: buffer.toString('base64'), media_type: contentType.split(';')[0].trim() }
  } catch {
    return null
  }
}

async function callClaude(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 1500,
  imageUrls: string[] = [],
  model = 'claude-sonnet-4-6'
) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 4 })

  let userContent: Anthropic.MessageParam['content']

  if (imageUrls.length > 0) {
    // Fetch images in parallel, skip failures
    const fetched = await Promise.all(imageUrls.slice(0, 5).map(fetchImageAsBase64))
    const imageBlocks: Anthropic.ImageBlockParam[] = fetched
      .filter((img): img is NonNullable<typeof img> => img !== null)
      .map(img => ({
        type: 'image' as const,
        source: { type: 'base64' as const, media_type: img.media_type as any, data: img.data },
      }))

    if (imageBlocks.length > 0) {
      userContent = [
        ...imageBlocks,
        { type: 'text' as const, text: userPrompt },
      ]
    } else {
      userContent = userPrompt
    }
  } else {
    userContent = userPrompt
  }

  const response = await client.messages.create({
    model,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: 'user', content: userContent }],
  })
  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  return { text, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens }
}

async function callDeepseek(systemPrompt: string, userPrompt: string) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY!}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      max_tokens: 1500,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content || ''
  return {
    text,
    inputTokens: data.usage?.prompt_tokens || 0,
    outputTokens: data.usage?.completion_tokens || 0,
  }
}

/**
 * Brief enrichment pre-pass — expands the 60-word calendar brief into a
 * fully-resolved creative direction before it reaches the main generation model.
 * Uses Haiku (~1s) so total latency stays within Vercel's 60s limit.
 * Falls back to the original direction on any failure — the main generation call
 * still proceeds normally, just without the enrichment layer.
 */
async function enrichBrief(params: {
  direction: string
  platform: Platform
  content_type: ContentType
  pillar: string
  brandDNACard: string
  revisionNotes: string
}): Promise<string> {
  if (!params.direction.trim()) return params.direction

  const { direction, platform, content_type, pillar, brandDNACard, revisionNotes } = params
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 2 })

  const revisionContext = revisionNotes
    ? `\nPREVIOUS VERSION WAS REJECTED. The new version must address this feedback:\n${revisionNotes}\n`
    : ''

  const user = `BRAND BRIEF:\n${brandDNACard}\n\nORIGINAL BRIEF (${platform} · ${content_type}${pillar ? ` · ${pillar}` : ''}):\n${direction}\n${revisionContext}
Expand this into a complete creative direction for the copywriter and image director. Write flowing professional prose — no JSON, no bullet points, no section headers. Cover all five of these areas:

CONCEPT: What this piece is really about — the underlying insight or tension that makes it interesting beyond just the surface topic.

HOOK OPTIONS: Write 3 distinct opening lines numbered 1, 2, 3. Each must be specific, brand-native, immediately stop the scroll, and feel like it could only come from this brand.

VISUAL CONCEPT: The exact scene, moment, or composition that makes this post work visually. Describe what is in frame, the light quality, the atmosphere, and why it serves this specific content.

KEY MESSAGE: The single idea the audience walks away with.

IMAGE DIRECTION: What the image must show for the caption to land — and vice versa. Be concrete about the visual-textual relationship.

Ground everything in this brand's specific world. No generic advice.`

  try {
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 700,
      system: 'You are a creative director at a boutique content agency. Expand the given brief into a rich creative direction that a copywriter and image director can execute immediately, without asking follow-up questions.',
      messages: [{ role: 'user', content: user }],
    })
    const text = msg.content[0].type === 'text' ? msg.content[0].text : ''
    return text.trim() || direction
  } catch (err: any) {
    console.warn('[generate] brief enrichment failed, using original direction:', err.message)
    return direction
  }
}

export async function POST(req: NextRequest) {
  if (!(await verifyOperatorAccess(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const ip = req.headers.get('x-forwarded-for') ?? 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
  }

  const { data: body, error: validationError } = await parseBody(req, ContentGenerateSchema)
  if (validationError) return validationError

  const { client_id, platform, content_type, pillar = '', direction = '', is_hero = false } = body
  // Reference images: URLs of images the operator uploaded for this specific post.
  // Passed directly to Claude as vision inputs alongside the text prompt.
  const referenceImages: string[] = body.reference_images ?? []

  const supabase = getSupabase()

  const { data: brand, error: brandError } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (brandError || !brand) {
    return NextResponse.json({
      error: 'Brand profile not found. Complete the brand profile before generating content.',
    }, { status: 404 })
  }

  // Tier enforcement — check post limits and platform/content_type access
  const { data: clientRow } = await supabase
    .from('clients')
    .select('tier, platforms')
    .eq('id', client_id)
    .single()

  const rawTier = clientRow?.tier || ''
  const tier: Tier = isValidTier(rawTier) ? rawTier : 'starter'
  const tierConfig = TIER_CONFIG[tier]
  // Use the platforms the operator has enabled for this client; fall back to tier defaults.
  const clientPlatforms: string[] = Array.isArray(clientRow?.platforms) && clientRow.platforms.length > 0
    ? clientRow.platforms
    : [...tierConfig.default_platforms]

  if (!clientPlatforms.includes(platform)) {
    return NextResponse.json({ error: `${platform} is not enabled for this client. Update platform settings in the dashboard.` }, { status: 402 })
  }
  if (!tierConfig.allowed_content_types.includes(content_type)) {
    return NextResponse.json({ error: `Your ${tier} plan does not include ${content_type} content. Upgrade to access this format.` }, { status: 402 })
  }

  // Check monthly post count (skip for regenerations via item_id)
  const existingItemId = String(body.item_id || '').trim().slice(0, 36)
  if (!existingItemId) {
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    const { count } = await supabase
      .from('content_items')
      .select('*', { count: 'exact', head: true })
      .eq('client_id', client_id)
      .gte('created_at', startOfMonth.toISOString())

    if ((count || 0) >= tierConfig.posts_per_month) {
      return NextResponse.json({ error: `Monthly limit reached (${tierConfig.posts_per_month} posts on ${tier} plan). Upgrade for more.` }, { status: 402 })
    }
  }

  // Revision notes: prefer explicit param in body (UI passes them on direct regenerate),
  // fall back to DB fetch (covers WF-GEN path where notes were saved via "Request revision").
  let revisionNotes = String(body.revision_notes || '').trim().slice(0, 1000)
  if (!revisionNotes && existingItemId) {
    const { data: existingItem } = await supabase
      .from('content_items')
      .select('revision_notes')
      .eq('id', existingItemId)
      .single()
    revisionNotes = existingItem?.revision_notes?.trim() || ''
  }

  // Brief enrichment: expand the 60-word calendar brief into a fully-resolved
  // creative direction before passing it to the main generation model. Haiku is
  // fast enough (~1s) to keep total latency within the 60s Vercel limit.
  // enrichedDirection is used ONLY for prompt building — the original direction
  // is kept for DB writes so the calendar brief stays intact.
  const enrichedDirection = direction
    ? await enrichBrief({
        direction,
        platform,
        content_type,
        pillar,
        brandDNACard: buildBrandDNACard(brand),
        revisionNotes,
      })
    : direction

  // Load brand reference images from the tagged library so Claude can see them
  // when writing the image_prompt — this is what makes prompts brand-specific.
  const { data: brandAssetsRaw } = await supabase
    .from('brand_image_assets')
    .select('id, url, tags, description, is_default')
    .eq('client_id', client_id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(5)

  const brandAssets: BrandAssetInfo[] = (brandAssetsRaw as any[] | null) ?? []
  const brandAssetUrls = brandAssets.map((a) => a.url)

  // Fallback to legacy brand_profiles.brand_images when library is empty
  const legacyBrandUrls = brandAssetUrls.length === 0 ? getBrandImageUrls(brand) : []
  const allBrandUrls = brandAssetUrls.length > 0 ? brandAssetUrls : legacyBrandUrls

  // Model routing — select the best AI model for this content type and tier
  const routingCtx: RoutingContext = {
    content_type,
    platform,
    client_tier: tier,
    has_brand_images: allBrandUrls.length > 0,
    is_hero,
  }
  const hasDeepseekKey = Boolean(process.env.DEEPSEEK_API_KEY)
  const textModelChoice = routeTextModel(routingCtx, hasDeepseekKey)

  // Build brand-aware system prompt and user prompt
  const systemPrompt = buildSystemPrompt(brand, platform, content_type)
  // Inject brand hooks block at the top of the user prompt — forces brand execution, not just context
  const brandHooks = buildBrandHooks(brand, platform)
  const baseUserPrompt = buildUserPrompt(platform, content_type, pillar, enrichedDirection, referenceImages.length > 0, brandAssets, revisionNotes)
  const userPrompt = `${brandHooks}\n\n${baseUserPrompt}`

  // Collect image URLs for Claude vision:
  // 1. Per-post reference images from operator (most specific — goes first)
  // 2. Brand image assets from tagged library (brand logos, products, spaces)
  // 3. Legacy brand_profiles.brand_images fallback when library is empty
  const allImageUrls = [...referenceImages, ...allBrandUrls].slice(0, 5)

  // Force Claude when images are present — Deepseek doesn't support vision
  const useModel = (textModelChoice === 'deepseek-chat' && allImageUrls.length === 0)
    ? 'deepseek'
    : 'claude'
  const claudeModel = textModelChoice !== 'deepseek-chat' ? textModelChoice : 'claude-sonnet-4-6'
  const maxTokens = content_type === 'carousel' ? 4000 : 2500

  let rawText: string
  let inputTokens: number
  let outputTokens: number

  let fallbackModelUsed = false
  try {
    if (useModel === 'deepseek') {
      const result = await callDeepseek(systemPrompt, userPrompt)
      rawText = result.text
      inputTokens = result.inputTokens
      outputTokens = result.outputTokens
    } else {
      let result: { text: string; inputTokens: number; outputTokens: number }
      try {
        result = await callClaude(systemPrompt, userPrompt, maxTokens, allImageUrls, claudeModel)
      } catch (primaryErr: any) {
        // If Opus failed, retry with Sonnet before giving up
        const fallbackClaudeModel = 'claude-sonnet-4-6'
        if (claudeModel !== fallbackClaudeModel) {
          console.warn(`[generate] ${claudeModel} failed — falling back to ${fallbackClaudeModel}: ${primaryErr.message}`)
          result = await callClaude(systemPrompt, userPrompt, maxTokens, allImageUrls, fallbackClaudeModel)
          fallbackModelUsed = true
        } else {
          throw primaryErr
        }
      }
      rawText = result.text
      inputTokens = result.inputTokens
      outputTokens = result.outputTokens
    }
  } catch (err: any) {
    return NextResponse.json({ error: `AI call failed: ${err.message}` }, { status: 500 })
  }

  let parsed: any
  try {
    parsed = extractJSON(rawText)
  } catch {
    console.error('Parse failed. Raw response:', rawText.slice(0, 500))
    return NextResponse.json({ error: 'Failed to parse AI response' }, { status: 500 })
  }

  const actualClaudeModel = fallbackModelUsed ? 'claude-sonnet-4-6' : claudeModel
  const cost = estimateCost(useModel, inputTokens, outputTokens)
  const modelName = useModel === 'deepseek' ? 'deepseek-chat' : actualClaudeModel

  // Shared content fields
  const textOverlay = parsed.text_overlay ? String(parsed.text_overlay).trim().slice(0, 500) : null
  const contentFields: Record<string, any> = {
    pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
    caption: String(parsed.caption || '').trim().slice(0, 2200),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
    image_prompt: String(parsed.image_prompt || parsed.slides?.[0]?.image_prompt || '').trim().slice(0, 4000),
    ai_model: modelName,
    updated_at: new Date().toISOString(),
    ...(parsed.slides || parsed.script || textOverlay ? {
      metadata: JSON.stringify({
        visual_series_anchor: parsed.visual_series_anchor || null,
        slides: parsed.slides || null,
        script: parsed.script || null,
        text_overlay: textOverlay,
      })
    } : {}),
  }

  // If item_id is provided, update the existing row instead of inserting
  let finalItemId: string
  let dbError = false

  if (existingItemId) {
    // Update mode — regenerate for same item
    // Also update direction so revision notes are persisted as the new brief
    if (direction) contentFields.direction = direction.slice(0, 2000)
    contentFields.status = 'in_review'
    const { error: updateError } = await supabase
      .from('content_items')
      .update(contentFields)
      .eq('id', existingItemId)

    if (updateError) {
      console.error('content_items update error:', updateError.message)
      dbError = true
    }
    finalItemId = existingItemId
  } else {
    // Insert mode — first generation
    const newItemId = crypto.randomUUID()
    const { error: insertError } = await supabase
      .from('content_items')
      .insert({
        id: newItemId,
        client_id,
        platform,
        content_type,
        direction,
        status: 'in_review',
        created_at: new Date().toISOString(),
        ...contentFields,
      })

    if (insertError) {
      console.error('content_items insert error:', insertError.message)
      dbError = true
    }
    finalItemId = newItemId
  }

  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      job_type: `${platform}_${content_type}`,
      model: modelName,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_eur: cost,
      fallback_used: fallbackModelUsed,
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  // When triggered by webhook with auto_image=true and an existing item, fire
  // generate-image as a separate independent Vercel function call so it doesn't
  // block this response or share this function's 60s timeout window.
  const autoImage = Boolean(body.auto_image)
  const imagePrompt = String(parsed.image_prompt || '').trim()
  if (autoImage && existingItemId && imagePrompt && !dbError) {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
    fetch(`${appUrl}/api/content/generate-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify({
        client_id,
        item_id: existingItemId,
        prompt: imagePrompt,
        platform,
        content_type,
        triggered_by: 'webhook',
        reference_image_ids: brandAssets.map((a) => a.id),
      }),
    }).catch(err => console.error('[generate] auto_image fire failed:', err.message))
  }

  return NextResponse.json({
    item_id: dbError ? null : finalItemId,
    caption: String(parsed.caption || '').trim().slice(0, 2200),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
    image_prompt: imagePrompt.slice(0, 4000),
    pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
    model_used: modelName,
    estimated_cost_eur: cost,
    visual_series_anchor: parsed.visual_series_anchor || null,
    slides: parsed.slides || null,
    script: parsed.script || null,
    text_overlay: textOverlay,
    // Brand reference image IDs to pass directly to generate-image.
    // Avoids running the picker a second time and keeps caption + image in sync.
    reference_image_ids: brandAssets.map((a) => a.id),
  })
}