import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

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

type ContentType = 'post' | 'reel' | 'story' | 'newsletter' | 'ad' | 'article' | 'video' | 'carousel'
type Platform = 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'

function selectModel(platform: Platform, content_type: ContentType, is_hero: boolean): 'claude' | 'deepseek' {
  if (platform === 'linkedin') return 'claude'
  if (platform === 'email') return 'claude'
  if (content_type === 'newsletter') return 'claude'
  if (content_type === 'reel') return 'claude'
  if (content_type === 'carousel') return 'claude'
  if (is_hero) return 'claude'
  return 'deepseek'
}

function estimateCost(model: 'claude' | 'deepseek', inputTokens: number, outputTokens: number): number {
  if (model === 'claude') return (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000
  return (inputTokens * 0.25 + outputTokens * 1.01) / 1_000_000
}

function buildSystemPrompt(brand: Record<string, any>, platform: Platform, content_type: ContentType): string {
  const voice = brand.brand_voice?.join(', ') || 'professional, friendly'
  const pillars = brand.content_pillars?.join(', ') || 'general content'
  const avoid = brand.words_to_avoid?.join(', ') || 'none'
  const forbidden = brand.forbidden_topics?.join(', ') || 'none'
  const ctas = brand.cta_preferences?.join(', ') || 'none specified'

  const baseContext = `You are a professional social media copywriter for a content agency.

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

CRITICAL: Your response must be ONLY a valid JSON object. No text before or after. No explanation. No markdown. No code blocks. Just the raw JSON object starting with { and ending with }.`

  if (content_type === 'carousel') {
    return `${baseContext}

Create a carousel with exactly 5 slides. First slide is the hook. Last slide has a CTA. Keep each slide short and punchy. Never use forbidden words or topics.

JSON format:
{
  "caption": "main post caption (max 300 chars)",
  "hashtags": ["hashtag1", "hashtag2", "hashtag3"],
  "pillar": "content pillar name",
  "slides": [
    { "slide_number": 1, "headline": "Hook headline", "body": "1-2 sentences", "image_prompt": "image prompt" },
    { "slide_number": 2, "headline": "Slide 2 headline", "body": "1-2 sentences", "image_prompt": "image prompt" },
    { "slide_number": 3, "headline": "Slide 3 headline", "body": "1-2 sentences", "image_prompt": "image prompt" },
    { "slide_number": 4, "headline": "Slide 4 headline", "body": "1-2 sentences", "image_prompt": "image prompt" },
    { "slide_number": 5, "headline": "CTA headline", "body": "Call to action", "image_prompt": "image prompt" }
  ]
}`
  }

  if (content_type === 'reel') {
    return `${baseContext}

Write a reel script. Hook grabs attention in first 3 seconds. Under 60 seconds total. Never use forbidden words or topics.

JSON format:
{
  "caption": "post caption",
  "hashtags": ["hashtag1", "hashtag2"],
  "image_prompt": "thumbnail image prompt",
  "pillar": "content pillar name",
  "script": {
    "hook": "Opening line (first 3 seconds)",
    "body": "Main content",
    "cta": "Closing call to action",
    "voiceover_notes": "Tone and delivery notes"
  }
}`
  }

  return `${baseContext}

Write in the brand voice. Tailor to the platform. Include a CTA when appropriate. Never use forbidden words or topics.

JSON format:
{
  "caption": "full caption text",
  "hashtags": ["hashtag1", "hashtag2"],
  "image_prompt": "detailed image generation prompt",
  "pillar": "content pillar name"
}`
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

async function callClaude(systemPrompt: string, userPrompt: string, maxTokens = 1024) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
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
      max_tokens: 1024,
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

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') ?? 'unknown'
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
  }

  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const platform = String(body.platform || '').trim().slice(0, 20) as Platform
  const content_type = String(body.content_type || 'post').trim().slice(0, 20) as ContentType
  const pillar = String(body.pillar || '').trim().slice(0, 100)
  const direction = String(body.direction || '').trim().slice(0, 2000)
  const is_hero = Boolean(body.is_hero)

  if (!client_id || !platform) {
    return NextResponse.json({ error: 'client_id and platform are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand, error: brandError } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (brandError || !brand) {
    return NextResponse.json({ error: 'Brand profile not found. Please complete the brand profile first.' }, { status: 404 })
  }

  const systemPrompt = buildSystemPrompt(brand, platform, content_type)
  const userPrompt = direction
    ? `Create a ${content_type} for ${platform}.${pillar ? ` Content pillar: ${pillar}.` : ''}\n\nBrief from operator:\n${direction}`
    : `Create a ${content_type} for ${platform}.${pillar ? ` Content pillar: ${pillar}.` : ''}`

  const modelChoice = selectModel(platform, content_type, is_hero)
  const useModel = modelChoice === 'deepseek' && process.env.DEEPSEEK_API_KEY ? 'deepseek' : 'claude'
  const maxTokens = content_type === 'carousel' ? 3000 : 1024

  let rawText: string
  let inputTokens: number
  let outputTokens: number

  try {
    if (useModel === 'deepseek') {
      const result = await callDeepseek(systemPrompt, userPrompt)
      rawText = result.text
      inputTokens = result.inputTokens
      outputTokens = result.outputTokens
    } else {
      const result = await callClaude(systemPrompt, userPrompt, maxTokens)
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
    return NextResponse.json({ error: 'Failed to parse AI response', raw: rawText.slice(0, 500) }, { status: 500 })
  }

  const cost = estimateCost(useModel, inputTokens, outputTokens)
  const modelName = useModel === 'claude' ? 'claude-sonnet-4-6' : 'deepseek-chat'
  const newItemId = crypto.randomUUID()

  const insertPayload: Record<string, any> = {
    id: newItemId,
    client_id,
    platform,
    content_type,
    pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
    direction,
    caption: String(parsed.caption || '').trim().slice(0, 2200),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
    image_prompt: String(parsed.image_prompt || parsed.slides?.[0]?.image_prompt || '').trim().slice(0, 1000),
    ai_model: modelName,
    status: 'in_review',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  if (parsed.slides || parsed.script) {
    insertPayload.metadata = JSON.stringify({
      slides: parsed.slides || null,
      script: parsed.script || null,
    })
  }

  const { error: insertError } = await supabase
    .from('content_items')
    .insert(insertPayload)

  if (insertError) {
    console.error('content_items insert error:', insertError.message)
  }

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
    item_id: insertError ? null : newItemId,
    caption: String(parsed.caption || '').trim().slice(0, 2200),
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
    image_prompt: String(parsed.image_prompt || parsed.slides?.[0]?.image_prompt || '').trim().slice(0, 1000),
    pillar: String(parsed.pillar || pillar || '').trim().slice(0, 100),
    model_used: modelName,
    estimated_cost_eur: cost,
    slides: parsed.slides || null,
    script: parsed.script || null,
  })
}