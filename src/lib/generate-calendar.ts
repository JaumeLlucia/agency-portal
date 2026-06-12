/**
 * Core calendar generation logic shared between:
 *  - /api/calendars/generate (HTTP endpoint for n8n / external callers)
 *  - The calendar page server action (direct call, avoids self-referencing HTTP)
 *
 * 3-stage agentic pipeline:
 *   1. Strategist (Sonnet)    — designs a SKELETON: dated slots (platform/type/pillar)
 *                                sized to the tier quota, plus the month's narrative.
 *   2. Brief Writer (Haiku)   — one focused call per slot, parallelized in batches of 5,
 *                                writes title/direction/rationale with full brand attention.
 *   3. Reviewer (Sonnet)      — programmatic stats (informational only) + one coherence
 *                                pass that can reassign pillars, reschedule, change format,
 *                                or flag a slot for rewrite before DB insert.
 *
 * Marketing judgment (pillar balance, format cadence, posting rhythm) is delegated to the
 * Strategist/Reviewer prompts as professional considerations — NOT enforced as fixed
 * numeric thresholds in code. Code-level validation is limited to structural correctness
 * (allowed platforms/types, valid dates within the target month).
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

// ─────────────────────────────────────────────────────────────────────────────
// COST ESTIMATION — local rates, kept independent of model-router.ts (which is
// mirrored by n8n WF-00 and scoped to image/video/audio + per-item text routing).
// ─────────────────────────────────────────────────────────────────────────────

const STAGE_MODEL_RATES_EUR_PER_1M: Record<string, { input: number; output: number }> = {
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-4-5-20251001': { input: 1, output: 5 },
}

function estimateStageCost(model: string, inputTokens: number, outputTokens: number): number {
  const rates = STAGE_MODEL_RATES_EUR_PER_1M[model]
  if (!rates) return 0
  return (inputTokens * rates.input + outputTokens * rates.output) / 1_000_000
}

// ─────────────────────────────────────────────────────────────────────────────
// FORMAT GUIDANCE — shared between Strategist (skeleton constraints) and
// Brief Writer (per-piece creative direction).
// ─────────────────────────────────────────────────────────────────────────────

const FORMAT_GUIDANCE: Record<string, string> = {
  story: 'story: 9:16 vertical, full-screen ephemeral content. A single image or moment that fills the screen — not a feed post adapted to vertical. Behind-the-scenes, time-limited, or direct-action moments work best.',
  reel: 'reel: short-form video, MAXIMUM 15 seconds. Needs a hook (first 2s), one core message, and a CTA — all inside 15 seconds. Never brief as if it were 30-60 seconds.',
  carousel: 'carousel: 5-slide educational or narrative arc — hook slide, 3 value slides, CTA slide.',
  post: 'post: single image, feed-optimized, 1:1 or 4:5 composition.',
}

function formatGuidanceBlock(allowedTypes: string[]): string {
  return allowedTypes
    .map((t) => FORMAT_GUIDANCE[t])
    .filter(Boolean)
    .map((line) => `  • ${line}`)
    .join('\n')
}

function formatDateForPrompt(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return iso
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARED TYPES
// ─────────────────────────────────────────────────────────────────────────────

interface SkeletonSlot {
  slot_index: number
  platform: string
  content_type: string
  pillar: string
  scheduled_at: string
  anchor_note: string
}

interface SkeletonResult {
  narrative_arc: string
  themes: string[]
  strategic_rationale: string
  slots: SkeletonSlot[]
  inputTokens: number
  outputTokens: number
}

interface BriefResult {
  title: string
  direction: string
  rationale: string
  inputTokens: number
  outputTokens: number
}

interface CalendarItemDraft extends SkeletonSlot {
  title: string
  direction: string
  rationale: string
}

interface PipelineContext {
  client: { id: string; name: string }
  brandSummary: string
  campaignDirection: string
  monthlyBrief: string
  revisionBlock: string
  publishedBlock: string
  postsQuota: number
  month: string
  allowedPlatforms: string[]
  allowedTypes: string[]
  monthStartDate: Date
  monthEndDate: Date
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 1 — STRATEGIST
// Produces the skeleton: dated slots (platform/type/pillar/anchor_note) sized to
// the tier quota, plus the month's narrative arc, themes, and rationale.
// ─────────────────────────────────────────────────────────────────────────────

function sanitizeSkeleton(raw: any, ctx: PipelineContext): SkeletonSlot[] {
  const monthMs = ctx.monthEndDate.getTime() - ctx.monthStartDate.getTime()
  const valid = (Array.isArray(raw?.slots) ? raw.slots : []).filter(
    (s: any) => ctx.allowedPlatforms.includes(s?.platform) && ctx.allowedTypes.includes(s?.content_type)
  )
  const capped = valid.slice(0, ctx.postsQuota)

  const sanitized = capped.map((s: any, i: number): SkeletonSlot => {
    let scheduled = new Date(s.scheduled_at)
    if (isNaN(scheduled.getTime()) || scheduled < ctx.monthStartDate || scheduled > ctx.monthEndDate) {
      const frac = capped.length > 1 ? i / (capped.length - 1) : 0
      scheduled = new Date(ctx.monthStartDate.getTime() + frac * monthMs)
    }
    return {
      slot_index: i,
      platform: s.platform,
      content_type: s.content_type,
      pillar: String(s.pillar || 'General').trim().slice(0, 100),
      scheduled_at: scheduled.toISOString(),
      anchor_note: String(s.anchor_note || '').trim().slice(0, 500),
    }
  })

  // Final pass: nudge any exact-timestamp collisions so the calendar UI sorts
  // cleanly. Pure DB hygiene — not a marketing/cadence rule.
  const seen = new Set<string>()
  for (const slot of sanitized) {
    let ts = slot.scheduled_at
    while (seen.has(ts)) {
      const d = new Date(ts)
      d.setMinutes(d.getMinutes() + 15)
      ts = d.toISOString()
    }
    seen.add(ts)
    slot.scheduled_at = ts
  }

  return sanitized
}

async function callStrategist(
  ctx: PipelineContext,
  feedback: string
): Promise<{ parsed: any; inputTokens: number; outputTokens: number }> {
  const { client, brandSummary, campaignDirection, monthlyBrief, revisionBlock, publishedBlock, postsQuota, month, allowedPlatforms, allowedTypes } = ctx

  const platformsUnion = allowedPlatforms.map((p) => `"${p}"`).join(' | ')
  const typesUnion = allowedTypes.map((t) => `"${t}"`).join(' | ')

  const userPrompt = [
    `Design the content calendar SKELETON for ${client.name}'s ${month} plan. Target: exactly ${postsQuota} slot${postsQuota !== 1 ? 's' : ''} across ${allowedPlatforms.join(', ')} using formats: ${allowedTypes.join(', ')}.`,
    '',
    'BRAND PROFILE:',
    brandSummary,
    '',
    campaignDirection ? `CLIENT CAMPAIGN DIRECTION FOR THIS MONTH:\n${campaignDirection}\n` : '',
    monthlyBrief ? `ADDITIONAL MONTHLY STRATEGY NOTES:\n${monthlyBrief}\n` : '',
    revisionBlock,
    publishedBlock,
    'FORMAT CONSTRAINTS:',
    formatGuidanceBlock(allowedTypes),
    '',
    'For each slot, decide:',
    `- platform: one of ${platformsUnion}`,
    `- content_type: one of ${typesUnion}`,
    '- pillar: which brand pillar this piece serves',
    `- scheduled_at: an ISO datetime within ${month}, with a realistic posting time for that platform (e.g. LinkedIn mid-morning weekdays, Instagram evenings)`,
    '- anchor_note: 1-2 sentences on what this specific piece should achieve and how it connects to the narrative arc',
    '',
    'Also provide:',
    '- narrative_arc: the overarching story this brand tells this month (one paragraph)',
    '- themes: 3-5 recurring thematic threads that weave through the calendar',
    '- strategic_rationale: why THIS distribution of pillars, formats, and cadence is the right call for this brand, this month — be specific to the brand, campaign, and any constraints above',
    '',
    feedback ? `CORRECTION NEEDED: ${feedback}\n` : '',
    `Return JSON only:\n{\n  "narrative_arc": string,\n  "themes": string[],\n  "strategic_rationale": string,\n  "slots": [\n    { "platform": ${platformsUnion}, "content_type": ${typesUnion}, "pillar": string, "scheduled_at": "ISO datetime", "anchor_note": string }\n  ]\n}`,
    `Generate exactly ${postsQuota} slots.`,
  ].filter(Boolean).join('\n')

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const msg = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 6000,
    system: [
      'You are a senior marketing strategist at a boutique content agency, planning next month\'s content calendar SKELETON for a client.',
      '',
      'You bring deep professional marketing judgment:',
      '- Pillar balance reflects THIS brand\'s priorities THIS month — not a universal ratio. A launch month might justify heavy concentration on one pillar; an awareness month might spread across many. Decide based on the brand\'s goals and any campaign direction provided.',
      '- Format cadence should serve recognition and habit-building where it helps (e.g. a signature weekly series), while avoiding accidental repetition that feels lazy. Distinguish strategic repetition from noise.',
      '- Platform behavior matters: Instagram favors visual consistency and frequent touchpoints; LinkedIn rewards depth and thought leadership at lower frequency; TikTok rewards experimentation and trend responsiveness.',
      '- Anchor moments (launches, seasonal events, major announcements) need protected, deliberate placement so routine content doesn\'t crowd them out.',
      '- Posting rhythm should be realistic for a small team to produce and review.',
      '',
      'Apply this judgment specifically to the brand, month, and campaign described in the user message — not as generic rules. There is no fixed formula for pillar percentages or consecutive-format limits; some campaigns legitimately concentrate on one pillar or format because that serves their purpose.',
      '',
      'Your output is a SKELETON only — platform, format, pillar, date, and a short anchor note per slot. The full creative briefs are written separately afterwards.',
      '',
      'Output ONLY valid JSON — no prose, no markdown, no code fences, no text before or after the opening { brace.',
    ].join('\n'),
    messages: [{ role: 'user', content: userPrompt }],
  })

  const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
  const parsed = extractJSON(textBlock?.text || '')
  return { parsed, inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens }
}

async function buildCalendarSkeleton(
  ctx: PipelineContext
): Promise<{ success: true } & SkeletonResult | { success: false; error: string }> {
  let parsed: any
  let inputTokens = 0
  let outputTokens = 0
  let feedback = ''

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await callStrategist(ctx, feedback)
      parsed = res.parsed
      inputTokens += res.inputTokens
      outputTokens += res.outputTokens
    } catch (err: any) {
      if (attempt === 1) return { success: false, error: `Strategist failed: ${err.message}` }
      continue
    }

    const validCount = Array.isArray(parsed?.slots)
      ? parsed.slots.filter((s: any) => ctx.allowedPlatforms.includes(s?.platform) && ctx.allowedTypes.includes(s?.content_type)).length
      : 0

    if (validCount > 0) break

    if (attempt === 1) {
      return { success: false, error: 'Strategist returned no slots matching the client\'s allowed platforms and content types after retry' }
    }
    feedback = `Your previous response had no usable slots. EVERY slot must use platform from {${ctx.allowedPlatforms.join(', ')}} and content_type from {${ctx.allowedTypes.join(', ')}}. Return corrected JSON only.`
  }

  const slots = sanitizeSkeleton(parsed, ctx)
  if (slots.length === 0) {
    return { success: false, error: 'Strategist returned no valid slots' }
  }

  return {
    success: true,
    narrative_arc: String(parsed.narrative_arc || '').trim(),
    themes: Array.isArray(parsed.themes) ? parsed.themes.map((t: any) => String(t)).slice(0, 8) : [],
    strategic_rationale: String(parsed.strategic_rationale || '').trim(),
    slots,
    inputTokens,
    outputTokens,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 2 — BRIEF WRITER
// One focused call per slot (Haiku), parallelized in batches of 5. Each call
// gets the full brand DNA card plus the month's narrative for coherence.
// ─────────────────────────────────────────────────────────────────────────────

async function writeSlotBrief(params: {
  slot: SkeletonSlot
  ctx: PipelineContext
  narrativeArc: string
  themes: string[]
  reviewerNote?: string
}): Promise<BriefResult> {
  const { slot, ctx, narrativeArc, themes, reviewerNote } = params

  const userPrompt = [
    `Write the creative brief for ONE piece in ${ctx.client.name}'s ${ctx.month} content calendar.`,
    '',
    'BRAND PROFILE:',
    ctx.brandSummary,
    '',
    narrativeArc ? `THIS MONTH'S NARRATIVE ARC:\n${narrativeArc}\n` : '',
    themes.length > 0 ? `THEMES: ${themes.join(', ')}\n` : '',
    ctx.revisionBlock,
    'THIS PIECE:',
    `- Platform: ${slot.platform}`,
    `- Format: ${slot.content_type}`,
    `- Pillar: ${slot.pillar}`,
    `- Scheduled: ${formatDateForPrompt(slot.scheduled_at)}`,
    `- Strategic note: ${slot.anchor_note || '(none provided — use your judgment based on the brand profile and narrative arc)'}`,
    '',
    'FORMAT GUIDANCE:',
    `  • ${FORMAT_GUIDANCE[slot.content_type] || 'Standard piece for this platform.'}`,
    '',
    reviewerNote ? `REVIEWER FEEDBACK ON A PREVIOUS DRAFT — address this in your brief:\n${reviewerNote}\n` : '',
    'Write:',
    '- title: short, specific (max 100 characters)',
    '- direction: creative brief — tone, visual angle, what to convey — 40-60 words',
    '- rationale: 1 sentence on why this piece fits the month\'s arc and this slot\'s strategic note',
    '',
    'Return JSON only: { "title": string, "direction": string, "rationale": string }',
  ].filter(Boolean).join('\n')

  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const msg = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 500,
      system: 'You are a senior copywriter at a boutique content agency. You write ONE creative brief at a time, with full attention to brand voice and the month\'s narrative. Output ONLY valid JSON — no prose, no markdown, no code fences.',
      messages: [{ role: 'user', content: userPrompt }],
    })
    const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
    const parsed = extractJSON(textBlock?.text || '')
    return {
      title: String(parsed.title || '').trim().slice(0, 100),
      direction: String(parsed.direction || '').trim().slice(0, 2000),
      rationale: String(parsed.rationale || '').trim().slice(0, 500),
      inputTokens: msg.usage.input_tokens,
      outputTokens: msg.usage.output_tokens,
    }
  } catch (err: any) {
    console.warn(`[generate-calendar] brief writer failed for slot ${slot.slot_index}, using fallback:`, err.message)
    return {
      title: `${slot.pillar} — ${slot.content_type}`,
      direction: slot.anchor_note || `Create a ${slot.content_type} for ${slot.platform} that serves the "${slot.pillar}" pillar, aligned with the brand's voice and this month's narrative.`,
      rationale: 'Auto-generated fallback — brief writer call failed.',
      inputTokens: 0,
      outputTokens: 0,
    }
  }
}

const BRIEF_BATCH_SIZE = 5

async function writeAllBriefs(
  slots: SkeletonSlot[],
  ctx: PipelineContext,
  narrativeArc: string,
  themes: string[]
): Promise<{ items: CalendarItemDraft[]; inputTokens: number; outputTokens: number }> {
  const items: CalendarItemDraft[] = []
  let inputTokens = 0
  let outputTokens = 0

  for (let i = 0; i < slots.length; i += BRIEF_BATCH_SIZE) {
    const batch = slots.slice(i, i + BRIEF_BATCH_SIZE)
    const results = await Promise.all(
      batch.map((slot) => writeSlotBrief({ slot, ctx, narrativeArc, themes }))
    )
    results.forEach((res, j) => {
      inputTokens += res.inputTokens
      outputTokens += res.outputTokens
      items.push({ ...batch[j], title: res.title, direction: res.direction, rationale: res.rationale })
    })
  }

  return { items, inputTokens, outputTokens }
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGE 3 — REVIEWER
// Programmatic stats are computed for CONTEXT only (handed to the LLM as facts,
// never used in code to reject/enforce). The coherence pass applies professional
// judgment and may reassign a pillar, reschedule, change format, or flag a slot
// for rewrite (re-run through the Brief Writer with feedback).
// ─────────────────────────────────────────────────────────────────────────────

function computeCalendarStats(items: CalendarItemDraft[]): { pillarCounts: Record<string, number>; maxConsecutiveType: number; totalItems: number } {
  const sorted = [...items].sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())
  const pillarCounts: Record<string, number> = {}
  for (const it of sorted) pillarCounts[it.pillar] = (pillarCounts[it.pillar] || 0) + 1

  let maxConsecutiveType = sorted.length > 0 ? 1 : 0
  let curType = sorted[0]?.content_type
  let curRun = 1
  for (let k = 1; k < sorted.length; k++) {
    if (sorted[k].content_type === curType) {
      curRun++
      maxConsecutiveType = Math.max(maxConsecutiveType, curRun)
    } else {
      curType = sorted[k].content_type
      curRun = 1
    }
  }

  return { pillarCounts, maxConsecutiveType, totalItems: sorted.length }
}

interface ReviewIssue {
  slot_index: number
  issue: string
  fix_type: 'reassign_pillar' | 'reschedule' | 'change_type' | 'rewrite'
  fix_detail: string
}

async function callReviewer(params: {
  items: CalendarItemDraft[]
  ctx: PipelineContext
  narrativeArc: string
  themes: string[]
  strategicRationale: string
}): Promise<{ overall_assessment: string; issues: ReviewIssue[]; inputTokens: number; outputTokens: number }> {
  const { items, ctx, narrativeArc, themes, strategicRationale } = params
  const stats = computeCalendarStats(items)
  const sorted = [...items].sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())

  const pillarLines = Object.entries(stats.pillarCounts)
    .map(([pillar, count]) => `${pillar}: ${count}/${stats.totalItems}`)
    .join(', ')

  const calendarLines = sorted.map((it) =>
    `[${it.slot_index}] ${formatDateForPrompt(it.scheduled_at)} · ${it.platform}/${it.content_type} · pillar="${it.pillar}"\n    Title: ${it.title}\n    Direction: ${it.direction}`
  ).join('\n')

  const userPrompt = [
    'STRATEGY THIS CALENDAR SHOULD EXECUTE:',
    `Narrative arc: ${narrativeArc || '(none)'}`,
    `Themes: ${themes.join(', ') || '(none)'}`,
    `Rationale: ${strategicRationale || '(none)'}`,
    '',
    'CALENDAR STATS (context only — these are facts, not rules to enforce):',
    `- ${stats.totalItems} pieces total`,
    `- Pillar distribution: ${pillarLines}`,
    `- Longest run of the same format back-to-back: ${stats.maxConsecutiveType}`,
    '',
    `ALLOWED CONTENT TYPES: ${ctx.allowedTypes.join(', ')}`,
    '',
    'FULL CALENDAR (index, date, platform/format, pillar, title, direction):',
    calendarLines,
    '',
    'Return JSON only:',
    '{',
    '  "overall_assessment": string,',
    '  "issues": [',
    '    { "slot_index": number, "issue": string, "fix_type": "reassign_pillar"|"reschedule"|"change_type"|"rewrite", "fix_detail": string }',
    '  ]',
    '}',
    '',
    'fix_detail meaning per fix_type: reassign_pillar -> new pillar name. reschedule -> new ISO datetime within the month. change_type -> new content_type (must be one of the allowed types). rewrite -> describe what is wrong so the brief can be rewritten.',
    'If there are no genuine issues, return an empty issues array.',
  ].join('\n')

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const msg = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    system: [
      'You are conducting the final strategic review of a content calendar before it goes live. You bring the same professional marketing judgment as the strategist who designed it — there is no fixed formula for pillar ratios or format cadence; what matters is whether THIS calendar serves THIS brand\'s goals THIS month.',
      '',
      'Review the full list of pieces against the strategy that guided their creation. Flag only genuine issues — a piece that contradicts the strategy, duplicates another piece\'s angle, is miscategorized (wrong pillar/format for its content), or sits awkwardly in the sequence. Do NOT flag normal concentration or repetition that serves a deliberate pattern — concentration and repetition are often intentional.',
      '',
      'For each issue, propose exactly ONE concrete fix using the fix_type/fix_detail schema described in the user message.',
      '',
      'Output ONLY valid JSON — no prose, no markdown, no code fences.',
    ].join('\n'),
    messages: [{ role: 'user', content: userPrompt }],
  })

  const textBlock = msg.content.find((c) => c.type === 'text') as { type: 'text'; text: string } | undefined
  const parsed = extractJSON(textBlock?.text || '')
  return {
    overall_assessment: String(parsed.overall_assessment || '').trim(),
    issues: Array.isArray(parsed.issues) ? parsed.issues : [],
    inputTokens: msg.usage.input_tokens,
    outputTokens: msg.usage.output_tokens,
  }
}

const MAX_REWRITES = 5

async function reviewCalendarDraft(params: {
  items: CalendarItemDraft[]
  ctx: PipelineContext
  narrativeArc: string
  themes: string[]
  strategicRationale: string
}): Promise<{ items: CalendarItemDraft[]; assessment: string; inputTokens: number; outputTokens: number }> {
  const { ctx, narrativeArc, themes, strategicRationale } = params
  // Work on a shallow copy so a failed/partial review never mutates the caller's array.
  const items = params.items.map((it) => ({ ...it }))

  let review: { overall_assessment: string; issues: ReviewIssue[]; inputTokens: number; outputTokens: number }
  try {
    review = await callReviewer({ items, ctx, narrativeArc, themes, strategicRationale })
  } catch (err: any) {
    console.warn('[generate-calendar] reviewer pass failed, proceeding without review:', err.message)
    return { items, assessment: '', inputTokens: 0, outputTokens: 0 }
  }

  const rewriteQueue: { index: number; note: string }[] = []

  for (const issue of review.issues.slice(0, 8)) {
    const item = items.find((it) => it.slot_index === issue.slot_index)
    if (!item) continue

    switch (issue.fix_type) {
      case 'reassign_pillar':
        if (issue.fix_detail?.trim()) item.pillar = issue.fix_detail.trim().slice(0, 100)
        break
      case 'reschedule': {
        const d = new Date(issue.fix_detail)
        if (!isNaN(d.getTime()) && d >= ctx.monthStartDate && d <= ctx.monthEndDate) {
          item.scheduled_at = d.toISOString()
        }
        break
      }
      case 'change_type':
        if (issue.fix_detail && ctx.allowedTypes.includes(issue.fix_detail.trim())) {
          item.content_type = issue.fix_detail.trim()
        }
        break
      case 'rewrite':
        if (rewriteQueue.length < MAX_REWRITES) rewriteQueue.push({ index: items.indexOf(item), note: issue.fix_detail || issue.issue })
        break
    }
  }

  let inputTokens = review.inputTokens
  let outputTokens = review.outputTokens

  if (rewriteQueue.length > 0) {
    const rewrites = await Promise.all(
      rewriteQueue.map(async ({ index, note }) => {
        const res = await writeSlotBrief({ slot: items[index], ctx, narrativeArc, themes, reviewerNote: note })
        return { index, res }
      })
    )
    for (const { index, res } of rewrites) {
      items[index].title = res.title
      items[index].direction = res.direction
      items[index].rationale = res.rationale
      inputTokens += res.inputTokens
      outputTokens += res.outputTokens
    }
  }

  // Re-run the timestamp-collision pass — a reschedule fix can collide with
  // another item's exact datetime.
  const seen = new Set<string>()
  for (const item of [...items].sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())) {
    let ts = item.scheduled_at
    while (seen.has(ts)) {
      const d = new Date(ts)
      d.setMinutes(d.getMinutes() + 15)
      ts = d.toISOString()
    }
    seen.add(ts)
    item.scheduled_at = ts
  }

  return { items, assessment: review.overall_assessment, inputTokens, outputTokens }
}

// ─────────────────────────────────────────────────────────────────────────────
// ORCHESTRATION
// ─────────────────────────────────────────────────────────────────────────────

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
        `These are content pieces the operator sent back for revision. They reveal what does NOT work for this brand. Actively steer away from the patterns, tones, formats, and angles that were rejected:`,
        ...revisionItems.map((i: any) =>
          `• [${i.platform} ${i.content_type}${i.pillar ? ` · ${i.pillar}` : ''}]: ${i.revision_notes}`
        ),
        '',
      ].join('\n')
    : ''

  const ctx: PipelineContext = {
    client: { id: client.id, name: client.name },
    brandSummary,
    campaignDirection,
    monthlyBrief,
    revisionBlock,
    publishedBlock,
    postsQuota,
    month,
    allowedPlatforms,
    allowedTypes,
    monthStartDate: new Date(monthStart),
    monthEndDate: new Date(monthEnd),
  }

  // ── Stage 1: Strategist — skeleton (slots + narrative) ─────────────────────
  const skeleton = await buildCalendarSkeleton(ctx)
  if (!skeleton.success) return { success: false, error: skeleton.error }

  // ── Stage 2: Brief Writer — per-slot title/direction/rationale, parallel ───
  const drafted = await writeAllBriefs(skeleton.slots, ctx, skeleton.narrative_arc, skeleton.themes)

  // ── Stage 3: Reviewer — programmatic stats (context) + coherence pass ─────
  const reviewed = await reviewCalendarDraft({
    items: drafted.items,
    ctx,
    narrativeArc: skeleton.narrative_arc,
    themes: skeleton.themes,
    strategicRationale: skeleton.strategic_rationale,
  })

  const dbNow = new Date().toISOString()

  const { data: calRecord, error: calErr } = await supabase
    .from('content_calendars')
    .upsert(
      {
        client_id,
        month,
        status: 'draft',
        themes: skeleton.themes,
        item_count: reviewed.items.length,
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

  const insertItems = reviewed.items.map((item) => ({
    id: crypto.randomUUID(),
    client_id,
    calendar_id: calendarId,
    platform: item.platform,
    content_type: item.content_type,
    pillar: item.pillar,
    title: item.title,
    direction: item.direction,
    rationale: item.rationale,
    scheduled_at: item.scheduled_at,
    status: 'draft',
    created_at: dbNow,
    updated_at: dbNow,
  }))

  const { error: insertErr } = await supabase.from('content_items').insert(insertItems)
  if (insertErr) return { success: false, error: insertErr.message }

  // Per-stage token/cost logging — closes the gap where calendar_generation
  // jobs previously logged no input_tokens/output_tokens/cost_eur.
  try {
    await supabase.from('generation_jobs').insert([
      {
        client_id,
        job_type: 'calendar_strategist',
        model: 'claude-sonnet-4-6',
        input_tokens: skeleton.inputTokens,
        output_tokens: skeleton.outputTokens,
        cost_eur: estimateStageCost('claude-sonnet-4-6', skeleton.inputTokens, skeleton.outputTokens),
        status: 'completed',
        triggered_by: 'operator',
      },
      {
        client_id,
        job_type: 'calendar_brief_writer',
        model: 'claude-haiku-4-5-20251001',
        input_tokens: drafted.inputTokens,
        output_tokens: drafted.outputTokens,
        cost_eur: estimateStageCost('claude-haiku-4-5-20251001', drafted.inputTokens, drafted.outputTokens),
        status: 'completed',
        triggered_by: 'operator',
      },
      {
        client_id,
        job_type: 'calendar_reviewer',
        model: 'claude-sonnet-4-6',
        input_tokens: reviewed.inputTokens,
        output_tokens: reviewed.outputTokens,
        cost_eur: estimateStageCost('claude-sonnet-4-6', reviewed.inputTokens, reviewed.outputTokens),
        status: 'completed',
        triggered_by: 'operator',
      },
    ])
  } catch { /* non-critical */ }

  return { success: true, calendar_id: calendarId, month, items_created: insertItems.length, themes: skeleton.themes }
}
