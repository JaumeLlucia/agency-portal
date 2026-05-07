/**
 * POST /api/content/items/[item_id]/finalize
 *
 * Final approval. Either:
 *   • Operator approves directly from in_review (publish_path = 'operator_direct')
 *   • Client approves from client_review (publish_path = 'client_approved')
 *
 * Sets status='approved'. The publishing queue (WF-12, every 15min) picks up
 * approved items where scheduled_at ≤ now and posts them to the platform.
 *
 * Body: { schedule_at?: ISO string }  // optional override of scheduled_at
 */

import { NextResponse, type NextRequest } from 'next/server'
import { identifyActor, loadItemForActor, getServiceSupabase } from '@/lib/item-auth'

const VALID_FROM = new Set(['in_review', 'client_review', 'revision_requested'])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const body = await req.json().catch(() => ({}))

  const auth = await identifyActor(req)
  if (!auth.ok || !auth.actor) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status || 401 })
  }

  const itemRes = await loadItemForActor(auth.actor, item_id)
  if (!itemRes.ok || !itemRes.item) {
    return NextResponse.json({ error: itemRes.error || 'Not found' }, { status: itemRes.status || 404 })
  }
  const item = itemRes.item

  // Clients can only finalize from client_review (which was forwarded to them).
  // Operators can finalize from in_review OR client_review (the operator can
  // approve on the client's behalf if needed).
  if (auth.actor.kind === 'client' && item.status !== 'client_review') {
    return NextResponse.json(
      { error: `Client can only approve from client_review. Current: ${item.status}` },
      { status: 400 },
    )
  }
  if (!VALID_FROM.has(item.status)) {
    return NextResponse.json(
      { error: `Cannot approve from status '${item.status}'.` },
      { status: 400 },
    )
  }

  // publish_path tells us who triggered the schedule (thesis metric)
  const publish_path =
    auth.actor.kind === 'client'
      ? 'client_approved'
      : item.status === 'client_review'
        ? 'client_approved' // operator approving on client's behalf — credit the client gate
        : 'operator_direct'

  const now = new Date().toISOString()
  const updates: Record<string, any> = {
    status: 'approved',
    approved_at: now,
    approved_by: auth.actor.kind === 'webhook' ? 'webhook' : auth.actor.kind,
    publish_path,
    updated_at: now,
  }

  if (body.schedule_at) {
    const ts = new Date(String(body.schedule_at))
    if (!isNaN(ts.getTime())) {
      updates.scheduled_at = ts.toISOString()
    }
  }

  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('content_items')
    .update(updates)
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    item_id,
    status: 'approved',
    publish_path,
    scheduled_at: updates.scheduled_at || item.scheduled_at,
  })
}
