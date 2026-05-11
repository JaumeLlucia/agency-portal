/**
 * POST /api/content/items/[item_id]/discard
 *
 * Either-party discard. Works at any stage (draft brief, in_review content,
 * client_review). Sets status='discarded' and stores an optional reason.
 *
 * Body: { reason?: string }
 *
 * Note: We do NOT physically delete — the row stays for audit and thesis
 * metrics. Status='discarded' (also accepts legacy 'rejected') is filtered
 * out of UI queues.
 */

import { NextResponse, type NextRequest } from 'next/server'
import { identifyActor, loadItemForActor, getServiceSupabase } from '@/lib/item-auth'

export const maxDuration = 60

const TERMINAL_STATUSES = new Set(['published', 'discarded', 'rejected'])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const body = await req.json().catch(() => ({}))
  const reason = String(body.reason || '').trim().slice(0, 500)

  const auth = await identifyActor(req)
  if (!auth.ok || !auth.actor) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status || 401 })
  }

  const itemRes = await loadItemForActor(auth.actor, item_id)
  if (!itemRes.ok || !itemRes.item) {
    return NextResponse.json({ error: itemRes.error || 'Not found' }, { status: itemRes.status || 404 })
  }
  const item = itemRes.item

  if (TERMINAL_STATUSES.has(item.status)) {
    return NextResponse.json({
      ok: true,
      item_id,
      status: item.status,
      message: `Item already terminal (status=${item.status})`,
    })
  }

  const now = new Date().toISOString()
  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('content_items')
    .update({
      status: 'discarded',
      revision_notes: reason || item.revision_notes,
      updated_at: now,
    })
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    item_id,
    status: 'discarded',
    by: auth.actor.kind === 'webhook' ? 'webhook' : auth.actor.kind,
  })
}
