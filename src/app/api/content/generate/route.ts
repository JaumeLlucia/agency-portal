import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

// ── Rate limiting (in-memory, per IP) ────────────────────────────
const rateLimitMap = new Map<string, { count: number; reset: number }>()
const RATE_LIMIT = 20
const RATE_WINDOW = 60_000 // 1 minute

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

// ── Supabase (service role) ───────────────────────────────────────
async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

// ── Model routing ─────────────────────────────────────────────────
type ContentType = 'post' | 'reel' | 'story' | 'newsletter' | 'ad'
type Platform = 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'

function selectModel(platform: Platform, content_type: ContentType, is_hero: boolean): 'claude' | 'deepseek' {
  if (platform === 'linkedin') return 'claude'
  if (platform === 'email') return 'claude'
  if (content_type === 'newsletter') return 'claude'
  if (content_type === 'reel') return 'claude'
  if (is_hero) return 'claude'
  return 'deepseek'
}

// ── Cost estimates (EUR) ──────────────────────────────────────────
function estimateCost(model: 'claude' | 'deepseek', inputTokens: number, outputTokens: number): number {
  if (model === 'claude') {
    return (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000
  }
  return (inputTokens * 0.25 + outputTokens * 1.01) / 1_000_000
}

// ── System prompt builder ─────────────────────────────────────────
function buildSystemPrompt(brand: Record<string, any>, platform: Platform, content_type: ContentType): string {
  const voice = brand.voice_adjectives?.join(', ') || 'professional, friendly'
  const pillars = brand.content_pillars?.join(', ') || 'general content'
  const avoid = brand.words_to_avoid?.join(', ') || 'none'
  const forbidden = brand.forbidden_topics?.join(', ') || 'none'
  const ctas = brand.cta_preferences?.join(', ') || 'none specified'

  return `You are a professional social media copywriter for a content agency.

BRAND: ${brand.tagline || 'No tagline provided'}
TARGET AUDIENCE: ${brand.target_audience || 'General audience'}
BRAND VOICE: ${voice}
CONTENT PILLARS: ${pillars}
VISUAL STYLE: ${brand.visual_style || 'Not specified'}
PREFERRED CTAs: ${ctas}
WORDS TO NEVER USE: ${avoid}
FORBIDDEN TOPICS: ${forbidden}

PLATFORM: ${platform}
CONTENT TYPE: ${content_type}

INSTRUCTIONS:
- Write in the brand voice described above
- Never use forbidden words or topics
- Tailor length and tone to the platform (Instagram: punchy, LinkedIn: professional, TikTok: casual/energetic)
- Include a natural CTA from the preferred list when appropriate
- Generate an image prompt that matches the visual style

RESPONSE FORMAT — respond ONLY with valid JSON, no markdown, no preamble:
{
  "caption": "the full caption text",
  "hashtags": ["hashtag1", "hashtag2"],
  "image_prompt": "detailed image generation prompt matching brand visual style",
  "pillar": "which content pillar this falls under"
}`
}

// ── Call Claude ───────────────────────────────────────────────────
async function callClaude(systemPrompt: string, userPrompt: string) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  })
  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  return {
    text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  }
}

// ── Call Deepseek ─────────────────────────────────────────────────
async function callDeeseek(systemPrompt: string, userPrompt: string) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY!}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      max_tokens: 1024,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  })
  const data = await response.json()
  const text = data.choices?.[0]?.message?.content || ''
  const inputTokens = data.usage?.prompt_tokens || 0
  const outputTokens = data.usage?.completion_tokens || 0
  return { text, inputTokens, outputTokens }
}

// ── Main route ────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  // Rate limit
  const ip = req.headers.get('x-forwarded-for') ?? 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
  }

  // Parse + sanitize body
  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const platform = String(body.platform || '').trim().slice(0, 20) as Platform
  const content_type = String(body.content_type || 'post').trim().slice(0, 20) as ContentType
  const pillar = String(body.pillar || '').trim().slice(0, 100)
  const direction = String(body.direction || '').trim().slice(0, 500)
  const is_hero = Boolean(body.is_hero)

  if (!client_id || !platform) {
    return NextResponse.json({ error: 'client_id and platform are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch brand profile
  const { data: brand, error: brandError } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (brandError || !brand) {
    return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })
  }

  // Build prompts
  const systemPrompt = buildSystemPrompt(brand, platform, content_type)
  const userPrompt = `Create a ${content_type} for ${platform}.${pillar ? ` Content pillar: ${pillar}.` : ''}${direction ? ` Direction: ${direction}.` : ''} Return only the JSON object.`

  // Select model + call API
  const modelChoice = selectModel(platform, content_type, is_hero)

  // Fallback to Claude if Deepseek key not set
  const useModel = modelChoice === 'deepseek' && process.env.DEEPSEEK_API_KEY
    ? 'deepseek'
    : 'claude'

  let rawText: string
  let inputTokens: number
  let outputTokens: number

  try {
    if (useModel === 'deepseek') {
      const result = await callDeeseek(systemPrompt, userPrompt)
      rawText = result.text
      inputTokens = result.inputTokens
      outputTokens = result.outputTokens
    } else {
      const result = await callClaude(systemPrompt, userPrompt)
      rawText = result.text
      inputTokens = result.inputTokens
      outputTokens = result.outputTokens
    }
  } catch (err: any) {
    return NextResponse.json({ error: `AI call failed: ${err.message}` }, { status: 500 })
  }

  // Parse JSON response
  let parsed: any
  try {
    const clean = rawText.replace(/```json|```/g, '').trim()
    parsed = JSON.parse(clean)
  } catch {
    return NextResponse.json({ error: 'Failed to parse AI response', raw: rawText }, { status: 500 })
  }

 const cost = estimateCost(useModel, inputTokens, outputTokens)
  const modelName = useModel === 'claude' ? 'claude-sonnet-4-6' : 'deepseek-chat'

  // Save content item
  const { data: contentItem } = await supabase
    .from('content_items')
    .insert({
      client_id,
      platform,
      content_type,
      pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
      direction,
      caption: String(parsed.caption || '').trim().slice(0, 2200),
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_prompt: String(parsed.image_prompt || '').trim().slice(0, 1000),
      ai_model: modelName,
      status: 'in_review',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  // Log generation job
  await supabase.from('generation_jobs').insert({
    client_id,
    job_type: `${platform}_${content_type}`,
    model: modelName,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_eur: cost,
    status: 'completed',
    triggered_by: 'operator',
  })// Log generation job
  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      job_type: `${platform}_${content_type}`,
      model: modelName,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_eur: cost,
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    item_id: contentItem?.id ?? null,
    caption: String(parsed.caption || '').trim().slice(0, 2200),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
    image_prompt: String(parsed.image_prompt || '').trim().slice(0, 1000),
    pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
    model_used: modelName,
    estimated_cost_eur: cost,
  })
}