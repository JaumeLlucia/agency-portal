/**
 * POST /api/content/items/[item_id]/revise-brief
 *
 * Auto-regenerate a calendar brief using the original direction + reviewer
 * feedback + brand DNA. The item stays in the same calendar slot — same
 * scheduled_at, platform, content_type — but title/direction/rationale are
 * rewritten. Status returns to 'draft' so the other party (or the same one)
 * can re-review.
 *
 * Body: { notes: string }
 *
 * Pushes the prior version into brief_revision_history (jsonb array) and
 * increments brief_revision_count.
 */

import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { identifyActor, loadItemForActor, getServiceSupabase } from '@/lib/item-auth'
import { buildBriefRevisionPrompt } from '@/lib/brand-prompt'

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  return null
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const body = await req.json().catch(() => ({}))
  const notes = String(body.notes || '').trim().slice(0, 1500)

  if (!notes) {
    return NextResponse.json({ error: 'notes are required' }, { status: 400 })
  }

  const auth = await identifyActor(req)
  if (!auth.ok || !auth.actor) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status || 401 })
  }

  const itemRes = await loadItemForActor(auth.actor, item_id)
  if (!itemRes.ok || !itemRes.item) {
    return NextResponse.json({ error: itemRes.error || 'Not found' }, { status: itemRes.status || 404 })
  }
  const item = itemRes.item

  // Only allow brief revision while the brief hasn't been generated yet.
  if (item.status !== 'draft') {
    return NextResponse.json(
      { error: `Brief revision only available in 'draft'. Current: ${item.status}. For finished content use revise-content.` },
      { status: 400 },
    )
  }

  const supabase = getServiceSupabase()
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', item.client_id)
    .single()

  if (!brand) {
    return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })
  }

  // Build revision prompt
  const { system, user } = buildBriefRevisionPrompt(
    {
      title: item.title || '',
      direction: item.direction || '',
      rationale: item.rationale || '',
      pillar: item.pillar || '',
      platform: item.platform || 'instagram',
      content_type: item.content_type || 'post',
      scheduled_at: item.scheduled_at,
    },
    notes,
    brand,
  )

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'AI not configured' }, { status: 500 })
  }

  let parsed: any = null
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 2 })
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1200,
      system,
      messages: [{ role: 'user', content: user }],
    })
    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    parsed = extractJSON(text)
  } catch (err: any) {
    return NextResponse.json({ error: `AI revision failed: ${err.message}` }, { status: 500 })
  }

  if (!parsed || !parsed.direction) {
    return NextResponse.json({ error: 'AI returned no direction' }, { status: 500 })
  }

  const newTitle = String(parsed.title || item.title || '').trim().slice(0, 200)
  const newDirection = String(parsed.direction).trim().slice(0, 2000)
  const newRationale = String(parsed.rationale || item.rationale || '').trim().slice(0, 800)

  // Push prior version into history
  const priorHistory = Array.isArray(item.brief_revision_history) ? item.brief_revision_history : []
  const priorVersion = {
    revised_at: new Date().toISOString(),
    by: auth.actor.kind === 'webhook' ? 'webhook' : auth.actor.kind,
    notes,
    prior_title: item.title,
    prior_direction: item.direction,
    prior_rationale: item.rationale,
  }
  const newHistory = [...priorHistory, priorVersion].slice(-10) // cap at 10

  const now = new Date().toISOString()
  const { data: updated, error } = await supabase
    .from('content_items')
    .update({
      title: newTitle,
      direction: newDirection,
      rationale: newRationale,
      brief_revision_count: (item.brief_revision_count || 0) + 1,
      brief_revision_history: newHistory,
      revision_notes: notes, // also store latest notes for visibility
      status: 'draft',
      updated_at: now,
    })
    .eq('id', item_id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    item: updated,
    revision_count: updated.brief_revision_count,
  })
}
