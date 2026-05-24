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
import { TIER_CONFIG, isValidTier, getDefaultPlatforms, type Tier } from '@/lib/tier-config'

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

/**
 * Strategic pre-thinking layer for calendar generation.
 * Sonnet designs the narrative arc, content mix, and thematic threads BEFORE
 * Haiku formats the final calendar JSON. The strategy output is injected into
 * Haiku's prompt as a concrete execution directive — this is what separates a
 * strategically coherent calendar from a list of disconnected post ideas.
 * Falls back gracefully (empty string) if the call fails.
 */
async function buildCalendarStrategy(params: {
  brandSummary: string
  campaignDirection: string
  monthlyBrief: string
  revisionBlock: string
  postsQuota: number
  month: string
  clientName: string
  allowedPlatforms: string[]
  allowedTypes: string[]
}): Promise<string> {
  const {
    brandSummary, campaignDirection, monthlyBrief, revisionBlock,
    postsQuota, month, clientName, allowedPlatforms, allowedTypes,
  } = params

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const userPrompt = [
    `Design the strategic content plan for ${clientName}'s ${month} calendar. They need ${postsQuota} piece${postsQuota !== 1 ? 's' : ''} across ${allowedPlatforms.join(', ')} using formats: ${allowedTypes.join(', ')}.`,
    '',
    'BRAND PROFILE:',
    brandSummary,
    '',
    campaignDirection ? `CLIENT CAMPAIGN DIRECTION:\n${campaignDirection}\n` : '',
    monthlyBrief ? `ADDITIONAL STRATEGY NOTES:\n${monthlyBrief}\n` : '',
    revisionBlock || '',
    `Think through and answer in plain prose — no JSON, no bullet lists, no section headers. Write as a creative director briefing their team:

1. NARRATIVE ARC: What single overarching story should this brand tell in ${month}? What emotional journey does the audience go on across the month?

2. THEMATIC THREADS: What are the 3-4 recurring themes that should weave through the calendar? How do they serve the brand's pillars and any campaign direction?

3. CONTENT MIX: Given the formats available (${allowedTypes.join(', ')}), what distribution makes sense and why? What does each format achieve for this brand specifically?

4. WHAT TO AVOID: Based on the revision history and brand constraints, what patterns, angles, or tones must be actively steered clear of? What should we do instead?

5. ANCHOR PIECES: Describe 2-3 high-impact pieces that should anchor this calendar — what they are about and why they matter for this brand this month.

Be specific and brand-grounded. Every recommendation must be actionable for this brand, this month — no generic strategy advice.`,
  ].filter(Boolean).join('\n')

  try {
    const msg = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1200,
      system: 'You are a senior marketing strategist at a boutique content agency. Your job is to think deeply about content strategy BEFORE the calendar is written — designing the narrative arc and content mix that will guide execution. Write in plain prose as a creative director briefing their team. No JSON, no bullet points.',
      messages: [{ role: 'user', content: userPrompt }],
    })
    const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
    return textBlock?.text?.trim() || ''
  } catch (err: any) {
    console.warn('[generate-calendar] strategy pre-pass failed, continuing without it:', err.message)
    return ''
  }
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

  // Date range for the target month — used to find already-published items
  const [y, m] = month.split('-').map(Number)
  const monthStart = new Date(y, m - 1, 1).toISOString()
  const monthEnd   = new Date(y, m, 0, 23, 59, 59).toISOString()

  const [{ data: client }, { data: brand }, { data: existingCalendar }, { data: publishedThisMonth }, { data: recentRevisions }] = await Promise.all([
    supabase.from('clients').select('id, name, tier, platforms').eq('id', client_id).single(),
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_calendars')
      .select('campaign_direction, monthly_brief')
      .eq('client_id', client_id)
      .eq('month', month)
      .maybeSingle(),
    // Fetch already-published items for this month regardless of calendar_id
    // (they may have been detached from the old calendar via a reset)
    supabase.from('content_items')
      .select('title, platform, content_type, pillar, scheduled_at')
      .eq('client_id', client_id)
      .eq('status', 'published')
      .gte('scheduled_at', monthStart)
      .lte('scheduled_at', monthEnd),
    // Fetch last 45 days of operator revision notes — the learning loop's
    // qualitative signal for what did NOT work. Fed into the new calendar
    // so Claude can actively steer away from rejected patterns.
    supabase.from('content_items')
      .select('platform, content_type, pillar, revision_notes')
      .eq('client_id', client_id)
      .not('revision_notes', 'is', null)
      .gte('updated_at', new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString())
      .order('updated_at', { ascending: false })
      .limit(10),
  ])

  if (!client) return { success: false, error: 'Client not found' }

  const rawTier = client.tier || ''
  const tier: Tier = isValidTier(rawTier) ? rawTier : 'starter'
  const tierConfig = TIER_CONFIG[tier]

  // Platforms: use the client's saved selection, fall back to tier defaults.
  const allowedPlatforms: string[] = Array.isArray(client.platforms) && client.platforms.length > 0
    ? client.platforms
    : getDefaultPlatforms(tier)

  // Content types: determined entirely by the tier.
  const allowedTypes: string[] = [...tierConfig.allowed_content_types]

  const alreadyPublished = publishedThisMonth || []
  // Reduce quota by however many pieces are already live this month
  const postsQuota = Math.max(tierConfig.posts_per_month - alreadyPublished.length, 1)
  const campaignDirection = existingCalendar?.campaign_direction || ''
  const monthlyBrief = brief || existingCalendar?.monthly_brief || ''

  const brandSummary = brand ? buildBrandDNACard(brand) : `Brand: ${client.name}`

  const platformsList = allowedPlatforms.join(', ')
  const typesList = allowedTypes.join(', ')
  // Build the content_type union for the JSON schema example in the prompt
  const typesUnion = allowedTypes.map(t => `"${t}"`).join(' | ')
  const platformsUnion = allowedPlatforms.map(p => `"${p}"`).join(' | ')

  // Build the already-published context block so Claude avoids duplicates
  // and can schedule the new pieces around dates already taken
  const publishedBlock = alreadyPublished.length > 0
    ? [
        `ALREADY PUBLISHED THIS MONTH (${alreadyPublished.length} piece${alreadyPublished.length > 1 ? 's' : ''}):`,
        'DO NOT duplicate these topics. Schedule new pieces on different dates.',
        ...alreadyPublished.map(p =>
          `• ${p.scheduled_at ? new Date(p.scheduled_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '?'} — [${p.platform}/${p.content_type}] ${p.title || p.pillar || 'untitled'}`
        ),
        '',
      ].join('\n')
    : ''

  // Build revision history block — what the operator explicitly rejected or revised.
  // This is the learning loop's qualitative signal fed back into calendar planning.
  const revisionItems = (recentRevisions || []).filter((i: any) => i.revision_notes?.trim())
  const revisionBlock = revisionItems.length > 0
    ? [
        `━━━ LEARNING LOOP — REVISION HISTORY (past 45 days) ━━━`,
        `These are content pieces the operator sent back for revision. They reveal what does NOT work for this brand. When planning this month's calendar, actively steer away from the patterns, tones, formats, and angles that were rejected:`,
        ...revisionItems.map((i: any) =>
          `• [${i.platform} ${i.content_type}${i.pillar ? ` · ${i.pillar}` : ''}]: ${i.revision_notes}`
        ),
        '',
      ].join('\n')
    : ''

  // Strategic pre-thinking: Sonnet designs the narrative arc and content mix
  // before Haiku formats the final calendar JSON. The strategy becomes a concrete
  // execution directive inside the Haiku prompt.
  const calendarStrategy = await buildCalendarStrategy({
    brandSummary,
    campaignDirection,
    monthlyBrief,
    revisionBlock,
    postsQuota,
    month,
    clientName: client.name,
    allowedPlatforms,
    allowedTypes,
  })

  const userPrompt = [
    `Generate ${postsQuota} content piece${postsQuota !== 1 ? 's' : ''} for ${month} for ${client.name}.${alreadyPublished.length > 0 ? ` (${alreadyPublished.length} piece${alreadyPublished.length > 1 ? 's' : ''} already published this month — generate only the remaining ${postsQuota}.)` : ''}`,
    '',
    'BRAND PROFILE:',
    brandSummary,
    '',
    campaignDirection ? `CLIENT CAMPAIGN DIRECTION FOR THIS MONTH:\n${campaignDirection}\n` : '',
    monthlyBrief ? `ADDITIONAL MONTHLY STRATEGY NOTES:\n${monthlyBrief}\n` : '',
    revisionBlock,
    calendarStrategy ? `━━━ MARKETING STRATEGY — EXECUTE THIS IN THE CALENDAR ━━━\nA senior strategist has designed the following plan. Every calendar item must serve this strategy. Do not deviate from the narrative arc, thematic threads, or anchor pieces described here:\n\n${calendarStrategy}\n` : '',
    publishedBlock,
    'INSTRUCTIONS:',
    `- ONLY use these platforms: ${platformsList}`,
    `- ONLY use these content types: ${typesList}`,
    '- Create a COHESIVE monthly strategy where pieces build a narrative arc across the month',
    '- Distribute pillars evenly — no pillar should exceed 40% of pieces',
    `- Vary formats across the allowed types (${typesList}) — do not repeat the same format more than 3 consecutive days`,
    '- Each piece must feel like part of a series that communicates a unified brand story, not standalone noise',
    '- Write the direction as a creative brief (tone, visual angle, what to convey) in 40-60 words — be concise',
    '- rationale: 1 sentence max explaining why this piece fits the month arc',
    '- If a campaign direction was provided, weave it throughout without making every piece explicitly about it',
    '- The BRAND PROFILE section contains a "LEARNED BRAND WRITING RULES" block extracted from approved content history. Apply those rules to every item — they define what actually works for this brand, not just what is declared in the brief.',
    revisionItems.length > 0 ? '- The REVISION HISTORY block shows what was explicitly rejected. Do not repeat those patterns, angles, or tones anywhere in this calendar.' : '',
    `- Spread scheduled_at dates evenly across the remaining days of ${month}`,
    '- FORMAT RULES (critical):',
    '  • story: 9:16 vertical, full-screen ephemeral content. Direction must describe a single image or moment that fills the screen — not a feed post adapted to vertical. Treat it as a behind-the-scenes, time-limited, or direct-action moment.',
    '  • reel: short-form video, MAXIMUM 15 seconds. Direction must specify a hook (first 2s), core message, and CTA that all fit inside 15 seconds. Do not brief reels as if they are 30 or 60 seconds.',
    '  • carousel: 5-slide educational or narrative arc — hook slide, 3 value slides, CTA slide.',
    '  • post: single image, feed-optimized, 1:1 or 4:5 composition.',
    '',
    `Return JSON: { themes: ["theme1","theme2"], items: [{ platform: ${platformsUnion}, content_type: ${typesUnion}, pillar: string, title: string, direction: string, scheduled_at: "ISO datetime", rationale: string }] }`,
  ].filter(Boolean).join('\n')

  let calendarData: any
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    // max_tokens raised to 8192 (Haiku's ceiling) — a 20-item calendar with
    // 40-60 word directions easily exceeds 4096 tokens and gets truncated.
    const msg = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 8192,
      system: 'You are a senior content strategist. Generate a monthly content calendar as valid JSON. Output ONLY the raw JSON object — no prose, no markdown, no code fences, no text before or after the opening { brace.',
      messages: [{ role: 'user', content: userPrompt }],
    })
    const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
    calendarData = extractJSON(textBlock?.text || '')
  } catch (err: any) {
    return { success: false, error: `Calendar generation failed: ${err.message}` }
  }

  const rawItems: any[] = calendarData.items || []
  const themes: string[] = calendarData.themes || []

  if (rawItems.length === 0) {
    return { success: false, error: 'Claude returned no items' }
  }

  // Hard-enforce tier and platform constraints on whatever Claude returned.
  // Items with a disallowed platform or type are dropped rather than coerced,
  // so the operator always gets a calendar that matches the client's plan.
  const validItems = rawItems.filter(
    (item: any) =>
      allowedPlatforms.includes(item.platform) &&
      allowedTypes.includes(item.content_type)
  )

  if (validItems.length === 0) {
    return { success: false, error: 'Claude returned no items matching the client\'s allowed platforms and content types' }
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
        item_count: validItems.length,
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

  const insertItems = validItems.slice(0, 60).map((item: any) => ({
    id: crypto.randomUUID(),
    client_id,
    calendar_id: calendarId,
    platform: item.platform,
    content_type: item.content_type,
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
  } catch { /* non-critical */ }

  return { success: true, calendar_id: calendarId, month, items_created: insertItems.length, themes }
}
