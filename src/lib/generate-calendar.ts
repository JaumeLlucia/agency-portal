/**
 * Core calendar generation logic shared between:
 *  - /api/calendars/generate (HTTP endpoint for n8n / external callers)
 *  - The calendar page server action (direct call, avoids self-referencing HTTP)
 *
 * Using the service role directly — no cookies needed here.
 */

import { createClient } from '@supabase/supabase-js'
import Anthropic from '@anthropic-ai/sdk'
import { buildBrandDNACard } from '@/lib/brand-prompt'

const POSTS_BY_TIER: Record<string, number> = { pro: 12, growth: 12, starter: 8 }

const VALID_PLATFORMS = ['instagram', 'linkedin', 'tiktok', 'facebook']
const VALID_TYPES = ['post', 'story', 'reel', 'carousel']

function extractJSON(text: string): any {
  const clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  // Log a snippet for debugging (first 300 chars + last 100 chars)
  const snippet = clean.length > 400
    ? `${clean.slice(0, 300)}…[${clean.length} chars total]…${clean.slice(-100)}`
    : clean
  console.error('[generate-calendar] JSON parse failed. Raw response snippet:', snippet)
  throw new Error(`No valid JSON in Claude response (${clean.length} chars). Check Vercel logs for snippet.`)
}

export type GenerateCalendarResult =
  | { success: true; calendar_id: string; month: string; items_created: number; themes: string[] }
  | { success: false; error: string }

export async function generateCalendarForClient(params: {
  client_id: string
  month?: string
  brief?: string
}): Promise<GenerateCalendarResult> {
  const { client_id, brief } = params

  const now = new Date()
  const month = params.month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const [{ data: client }, { data: brand }, { data: existingCalendar }] = await Promise.all([
    supabase.from('clients').select('id, name, tier').eq('id', client_id).single(),
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_calendars')
      .select('campaign_direction, monthly_brief')
      .eq('client_id', client_id)
      .eq('month', month)
      .maybeSingle(),
  ])

  if (!client) return { success: false, error: 'Client not found' }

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
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    // Haiku is used here intentionally: calendar planning is a structural task
    // (what post, when, what pillar) — not final creative copy. Haiku generates
    // 200+ tokens/sec so the full response arrives in <10s, well within Vercel's
    // 60s limit. Creative quality comes from caption generation (Sonnet/Opus).
    const msg = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: 'You are a senior content strategist. Generate a monthly content calendar as valid JSON. Output ONLY the JSON object — no prose, no markdown code fences, no explanatory text before or after.',
      messages: [{ role: 'user', content: userPrompt }],
    })
    const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
    calendarData = extractJSON(textBlock?.text || '')
  } catch (err: any) {
    return { success: false, error: `Calendar generation failed: ${err.message}` }
  }

  const items: any[] = calendarData.items || []
  const themes: string[] = calendarData.themes || []

  if (items.length === 0) {
    return { success: false, error: 'Claude returned no items' }
  }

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

  if (calErr || !calRecord) {
    return { success: false, error: calErr?.message || 'Failed to save calendar' }
  }

  const calendarId = calRecord.id

  await supabase.from('content_items').delete().eq('calendar_id', calendarId).eq('status', 'draft')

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
  if (insertErr) return { success: false, error: insertErr.message }

  try {
    await supabase.from('generation_jobs').insert({
      client_id,
      job_type: 'calendar_generation',
      model: 'claude-haiku-4-5-20251001',
      status: 'completed',
      triggered_by: 'operator',
    })
  } catch {}

  return { success: true, calendar_id: calendarId, month, items_created: insertItems.length, themes }
}
