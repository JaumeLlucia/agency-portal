/**
 * POST /api/calendars/generate
 *
 * Replicates WF-01 logic: generates a monthly content calendar for a client
 * using Claude, then saves it as draft items via /api/webhooks/save-calendar.
 *
 * Body: { client_id: string, month?: string (YYYY-MM), brief?: string }
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { timingSafeEqual } from 'crypto'
import { buildBrandDNACard } from '@/lib/brand-prompt'

export const maxDuration = 60

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

function verifySecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return true // dev — no secret set
  const incoming = req.headers.get('x-webhook-secret') || ''
  try { return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret)) } catch { return false }
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON in Claude response')
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: any[]) => cs.forEach(({ name, value, options }: any) => cookieStore.set(name, value, options)),
      },
    }
  )
}

const POSTS_BY_TIER: Record<string, number> = { pro: 12, growth: 12, starter: 8 }

export async function POST(req: NextRequest) {
  if (!verifySecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { client_id, month: monthParam, brief } = body

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const now = new Date()
  const month = monthParam || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const supabase = await getSupabase()

  const [{ data: client }, { data: brand }, { data: existingCalendar }] = await Promise.all([
    supabase.from('clients').select('id, name, tier').eq('id', client_id).single(),
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_calendars')
      .select('campaign_direction, monthly_brief')
      .eq('client_id', client_id)
      .eq('month', month)
      .maybeSingle(),
  ])

  if (!client) return NextResponse.json({ error: 'Client not found' }, { status: 404 })

  const tier = client.tier || 'starter'
  const postsQuota = POSTS_BY_TIER[tier] || 8
  const campaignDirection = existingCalendar?.campaign_direction || ''
  const monthlyBrief = brief || existingCalendar?.monthly_brief || ''

  const brandSummary = brand ? buildBrandDNACard(brand) : `Brand: ${client.name}`

  const userPrompt = [
    `Generate ${postsQuota} content pieces for ${month} for ${client.name}.`,
    '',
    'BRAND PROFILE:',
    brandSummary,
    '',
    campaignDirection ? `CLIENT CAMPAIGN DIRECTION FOR THIS MONTH:\n${campaignDirection}\n` : '',
    monthlyBrief ? `ADDITIONAL MONTHLY STRATEGY NOTES:\n${monthlyBrief}\n` : '',
    'INSTRUCTIONS:',
    '- Create a COHESIVE monthly strategy where pieces build a narrative arc across the month',
    '- Distribute pillars evenly — no pillar should exceed 40% of pieces',
    '- Vary formats (posts, carousels, reels) — do not repeat the same format more than 3 consecutive days',
    '- Each piece must feel like part of a series that communicates a unified brand story, not standalone noise',
    '- Write the direction as a creative brief (tone, visual angle, what to convey) in 60-100 words',
    '- If a campaign direction was provided, weave it throughout without making every piece explicitly about it',
    `- Spread scheduled_at dates evenly across the month (${month})`,
    '',
    `Return JSON: { themes: [array of 2-4 overarching monthly themes], items: [{ platform: "instagram", content_type: "post"|"reel"|"story"|"carousel", pillar: string, title: string (5-10 word topic title), direction: string (60-100 word creative brief), scheduled_at: ISO datetime in ${month}, rationale: string (1-2 sentences why this piece and how it fits the month arc) }] }`,
  ].filter(Boolean).join('\n')

  let calendarData: any
  try {
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 16000,
      system: 'You are a senior content strategist. Generate a monthly content calendar as valid JSON. Include no text outside the JSON object.',
      messages: [{ role: 'user', content: userPrompt }],
    })
    const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
    const text = textBlock?.text || ''
    calendarData = extractJSON(text)
  } catch (err: any) {
    return NextResponse.json({ error: `Calendar generation failed: ${err.message}` }, { status: 500 })
  }

  const items: any[] = calendarData.items || []
  const themes: string[] = calendarData.themes || []

  if (items.length === 0) {
    return NextResponse.json({ error: 'Claude returned no items' }, { status: 500 })
  }

  // Save via save-calendar logic inline (same schema as WF-01 calls)
  const dbNow = new Date().toISOString()

  const { data: calRecord, error: calErr } = await supabase
    .from('content_calendars')
    .upsert(
      {
        client_id,
        month,
        status: 'draft',
        themes,
        item_count: items.length,
        generated_at: dbNow,
        updated_at: dbNow,
      },
      { onConflict: 'client_id,month' }
    )
    .select('id')
    .single()

  if (calErr) return NextResponse.json({ error: calErr.message }, { status: 500 })

  const calendarId = calRecord!.id

  // Clear existing drafts before re-inserting
  await supabase.from('content_items').delete().eq('calendar_id', calendarId).eq('status', 'draft')

  const VALID_PLATFORMS = ['instagram', 'linkedin', 'tiktok', 'facebook']
  const VALID_TYPES = ['post', 'story', 'reel', 'carousel']

  const insertItems = items.slice(0, 60).map((item: any) => ({
    id: crypto.randomUUID(),
    client_id,
    calendar_id: calendarId,
    platform: VALID_PLATFORMS.includes(item.platform) ? item.platform : 'instagram',
    content_type: VALID_TYPES.includes(item.content_type) ? item.content_type : 'post',
    pillar: String(item.pillar || '').trim().slice(0, 100),
    title: String(item.title || '').trim().slice(0, 100),
    direction: String(item.direction || '').trim().slice(0, 2000),
    rationale: String(item.rationale || '').trim().slice(0, 500),
    scheduled_at: item.scheduled_at || dbNow,
    status: 'draft',
    created_at: dbNow,
    updated_at: dbNow,
  }))

  const { error: insertErr } = await supabase.from('content_items').insert(insertItems)
  if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 })

  // Log generation job (non-critical)
  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      job_type: 'calendar_generation',
      model: 'claude-sonnet-4-6',
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch {}

  return NextResponse.json({
    calendar_id: calendarId,
    month,
    items_created: insertItems.length,
    themes,
  })
}
