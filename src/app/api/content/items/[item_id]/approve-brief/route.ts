/**
 * POST /api/content/items/[item_id]/approve-brief
 *
 * Either-party brief approval. The item moves from `draft` → `pending_generation`
 * and we fire a fire-and-forget webhook to /api/webhooks/run-generation, which
 * triggers WF-GEN (n8n) to produce the actual content. WF-03's daily poll is
 * gone — generation now starts the moment a brief is approved.
 *
 * Stamps:
 *   approved_by         = 'operator' | 'client'
 *   brief_approved_at   = now
 *
 * THESIS NOTE: Tightening the loop from "approve at any time + content arrives
 * tomorrow morning" to "approve + content arrives in 90 seconds" is the
 * single biggest UX shift in this redesign.
 */

import { NextResponse, type NextRequest } from 'next/server'
import { identifyActor, loadItemForActor, getServiceSupabase, fireRunGeneration } from '@/lib/item-auth'

export const maxDuration = 60

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const auth = await identifyActor(req)
  if (!auth.ok || !auth.actor) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status || 401 })
  }

  const itemRes = await loadItemForActor(auth.actor, item_id)
  if (!itemRes.ok || !itemRes.item) {
    return NextResponse.json({ error: itemRes.error || 'Not found' }, { status: itemRes.status || 404 })
  }
  const item = itemRes.item

  // Idempotency: only act if the brief is in 'draft'. If already approved or
  // generating, treat as success (no-op) so duplicate clicks don't error.
  if (item.status !== 'draft') {
    return NextResponse.json({
      ok: true,
      item_id,
      status: item.status,
      message: `Already past brief stage (status=${item.status})`,
    })
  }

  const actorKind = auth.actor.kind === 'webhook' ? 'webhook' : auth.actor.kind
  const now = new Date().toISOString()

  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('content_items')
    .update({
      status: 'pending_generation',
      brief_approved_at: now,
      approved_by: actorKind,
      updated_at: now,
    })
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Mark calendar approved and record when generation was first triggered.
  // Remove the status filter so generation_triggered_at is always set, even
  // on subsequent individual approvals after the calendar is already 'approved'.
  if (item.calendar_id) {
    await supabase
      .from('content_calendars')
      .update({
        status: 'approved',
        approved_at: now,
        generation_triggered_at: now,
        updated_at: now,
      })
      .eq('id', item.calendar_id)
  }

  // Await the fire so Vercel doesn't terminate before the HTTP trigger is sent.
  // run-generation returns immediately (200) then does work in its own 60s window.
  await fireRunGeneration(item_id)

  return NextResponse.json({
    ok: true,
    item_id,
    status: 'pending_generation',
    approved_by: actorKind,
  })
}
