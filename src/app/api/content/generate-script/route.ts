// src/app/api/content/generate-script/route.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { buildVideoScriptSystemPrompt, type Platform } from '@/lib/brand-prompt'
import { estimateCost } from '@/lib/brand-prompt'

// Claude script calls occasionally run 20-30s with long system prompts.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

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

function isTransientError(err: any): boolean {
  const status = err.status || err.response?.status
  // Retry on transient errors: rate limits, server errors, API overload
  return [429, 500, 502, 503, 504, 529].includes(status)
}

async function callClaudeWithRetry(
  systemPrompt: string,
  userPrompt: string,
  maxRetries = 3,
): Promise<any> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 2000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      })
    } catch (err: any) {
      if (!isTransientError(err) || attempt === maxRetries - 1) {
        throw err
      }
      // Exponential backoff: 1s, 2s, 4s
      const delay = Math.pow(2, attempt) * 1000
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found')
}

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id || '').trim().slice(0, 36)
  const direction = String(body.direction || '').trim().slice(0, 500)
  const duration  = Math.min(Math.max(parseInt(body.duration) || 30, 15), 60)
  const platform  = String(body.platform || 'instagram').trim().slice(0, 20) as Platform

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  // Always use Claude for video scripts — brand voice quality is critical
  const systemPrompt = buildVideoScriptSystemPrompt(brand, platform, duration, direction || undefined)
  const userPrompt = `Create a ${duration}-second video script for ${platform}. Return only the JSON object.`

  let response: any
  try {
    response = await callClaudeWithRetry(systemPrompt, userPrompt)
  } catch (err: any) {
    const status = err.status || err.response?.status || 500
    const message = err.error?.message || err.message || 'API call failed'
    return NextResponse.json({ error: `AI call failed: ${message}` }, { status })
  }

  const rawText = response.content[0].type === 'text' ? response.content[0].text : ''

  let parsed: any
  try {
    parsed = extractJSON(rawText)
  } catch {
    return NextResponse.json({ error: 'Failed to parse script from AI' }, { status: 500 })
  }

  // Persist caption, hashtags, and video metadata to content item
  await supabase
    .from('content_items')
    .update({
      caption:    parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:   Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      metadata:   JSON.stringify({
        voiceover: parsed.voiceover || null,
        shots:     Array.isArray(parsed.shots) ? parsed.shots : null,
      }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Log
  const cost = estimateCost('claude', response.usage.input_tokens, response.usage.output_tokens)
  try {
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'script',
    model: 'claude-sonnet-4-6',
    cost_eur: cost,
    status: 'completed', triggered_by: 'operator',
  })
} catch { /* non-critical */ }

  return NextResponse.json({
    voiceover: parsed.voiceover,
    shots:     parsed.shots,
    caption:   parsed.caption,
    hashtags:  parsed.hashtags,
    cost_eur:  cost,
  })
}