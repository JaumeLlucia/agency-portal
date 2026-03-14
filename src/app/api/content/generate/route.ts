// src/app/api/content/generate/route.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import {
  buildCaptionSystemPrompt,
  enrichImagePrompt,
  selectModel,
  estimateCost,
  type Platform,
  type ContentType,
} from '@/lib/brand-context'

const rateLimitMap = new Map<string, { count: number; reset: number }>()
function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const entry = rateLimitMap.get(ip)
  if (!entry || now > entry.reset) { rateLimitMap.set(ip, { count: 1, reset: now + 60_000 }); return true }
  if (entry.count >= 20) return false
  entry.count++
  return true
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    cookies: { getAll: () => cookieStore.getAll(), setAll: (cs) => cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) },
  })
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const s = clean.indexOf('{'), e = clean.lastIndexOf('}')
  if (s !== -1 && e > s) { try { return JSON.parse(clean.slice(s, e + 1)) } catch {} }
  throw new Error('No valid JSON')
}

async function callClaude(sys: string, usr: string, maxTokens = 1500) {
  const c = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const r = await c.messages.create({ model: 'claude-sonnet-4-6', max_tokens: maxTokens, system: sys, messages: [{ role: 'user', content: usr }] })
  return { text: r.content[0].type === 'text' ? r.content[0].text : '', inputTokens: r.usage.input_tokens, outputTokens: r.usage.output_tokens }
}

async function callDeepseek(sys: string, usr: string) {
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY!}` },
    body: JSON.stringify({ model: 'deepseek-chat', max_tokens: 1500, messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }] }),
  })
  const d = await r.json()
  return { text: d.choices?.[0]?.message?.content || '', inputTokens: d.usage?.prompt_tokens || 0, outputTokens: d.usage?.completion_tokens || 0 }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') ?? 'unknown'
  if (!checkRateLimit(ip)) return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })

  const body         = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const platform     = String(body.platform || '').trim().slice(0, 20) as Platform
  const content_type = String(body.content_type || 'post').trim().slice(0, 20) as ContentType
  const pillar       = String(body.pillar || '').trim().slice(0, 100)
  const direction    = String(body.direction || '').trim().slice(0, 2000)
  const is_hero      = Boolean(body.is_hero)
  const item_id      = body.item_id ? String(body.item_id).trim().slice(0, 36) : null

  if (!client_id || !platform) return NextResponse.json({ error: 'client_id and platform are required' }, { status: 400 })

  const supabase = await getSupabase()
  const { data: brand, error: brandError } = await supabase.from('brand_profiles').select('*').eq('client_id', client_id).single()
  if (brandError || !brand) return NextResponse.json({ error: 'Brand profile not found. Complete the brand profile first.' }, { status: 404 })

  const systemPrompt = buildCaptionSystemPrompt(brand, platform, content_type)
  const userPrompt = [`Create a ${content_type} for ${platform}.`, pillar ? `Content pillar: ${pillar}.` : '', direction ? `\nOperator brief:\n${direction}` : '', '\nReturn only the JSON object.'].filter(Boolean).join(' ')

  const modelChoice = selectModel(platform, content_type, is_hero)
  const useModel = modelChoice === 'deepseek' && process.env.DEEPSEEK_API_KEY ? 'deepseek' : 'claude'

  let rawText: string, inputTokens: number, outputTokens: number
  try {
    const result = useModel === 'deepseek' ? await callDeepseek(systemPrompt, userPrompt) : await callClaude(systemPrompt, userPrompt, content_type === 'carousel' ? 3000 : 1500)
    rawText = result.text; inputTokens = result.inputTokens; outputTokens = result.outputTokens
  } catch (err: any) {
    return NextResponse.json({ error: `AI call failed: ${err.message}` }, { status: 500 })
  }

  let parsed: any
  try { parsed = extractJSON(rawText) } catch {
    return NextResponse.json({ error: 'AI returned malformed response. Please retry.' }, { status: 500 })
  }

  if (parsed.image_prompt) parsed.image_prompt = enrichImagePrompt(parsed.image_prompt, brand, platform, content_type)

  if (item_id) {
    await supabase.from('content_items').update({ caption: parsed.caption?.trim().slice(0, 2200) || null, hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [], status: 'in_review', updated_at: new Date().toISOString() }).eq('id', item_id)
  }

  const cost = estimateCost(useModel, inputTokens, outputTokens)
  try {
  await supabase.from('generation_jobs').insert({
    client_id, item_id: item_id || null,
    job_type: 'caption',
    model: useModel === 'claude' ? 'claude-sonnet-4-6' : 'deepseek-chat',
    cost_eur: cost, status: 'completed',
    triggered_by: body.trigger || 'operator',
  })
} catch { /* non-critical */ }
  return NextResponse.json({ caption: parsed.caption, hashtags: parsed.hashtags, image_prompt: parsed.image_prompt, pillar: parsed.pillar || pillar, script: parsed.script || null, model_used: useModel, cost_eur: cost })
}