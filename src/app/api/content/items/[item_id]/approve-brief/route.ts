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

  const actorKind = auth.actor.kind === 'webhook' ? 'webhook' : auth.actor.kind
  const now = new Date().toISOString()
  const supabase = getServiceSupabase()

  // Retry: item stuck at pending_generation, generating, or failed.
  // Reset to pending_generation and re-fire run-generation.
  const RETRY_STATUSES = ['pending_generation', 'generating', 'failed']
  if (RETRY_STATUSES.includes(item.status)) {
    console.log(`[approve-brief] item ${item_id} at ${item.status} — resetting to pending_generation and re-triggering`)
    const now = new Date().toISOString()
    // Reset so run-generation's idempotency check doesn't skip it.
    if (item.status !== 'pending_generation') {
      await supabase
        .from('content_items')
        .update({ status: 'pending_generation', revision_notes: null, updated_at: now })
        .eq('id', item_id)
    }
    try {
      await fireRunGeneration(item_id)
      return NextResponse.json({ ok: true, item_id, status: 'pending_generation', message: 'Generation re-triggered' })
    } catch (err: any) {
      console.error(`[approve-brief] re-trigger failed for ${item_id}:`, err.message)
      return NextResponse.json({ error: err.message }, { status: 502 })
    }
  }

  // For any other non-draft status, no-op.
  if (item.status !== 'draft') {
    return NextResponse.json({
      ok: true,
      item_id,
      status: item.status,
      message: `Already past brief stage (status=${item.status})`,
    })
  }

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
  try {
    await fireRunGeneration(item_id)
  } catch (err: any) {
    // Brief IS approved in the DB but generation trigger failed.
    // Return a 502 so the UI shows the error — user can retry by clicking Approve again.
    console.error(`[approve-brief] fireRunGeneration failed for ${item_id}:`, err.message)
    return NextResponse.json({
      error: `Brief approved but generation trigger failed: ${err.message}. Click Approve again to retry.`,
      item_id,
      status: 'pending_generation',
    }, { status: 502 })
  }

  return NextResponse.json({
    ok: true,
    item_id,
    status: 'pending_generation',
    approved_by: actorKind,
  })
}
