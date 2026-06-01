/**
 * POST /api/content/items/[item_id]/forward-to-client
 *
 * Operator-only. Moves a generated piece from operator's review queue
 * (status='in_review') into the client's review queue (status='client_review').
 *
 * From the user's prompt: "when approved or sent to the client" — this is the
 * "sent to the client" path. The item is not yet scheduled to publish.
 */

import { NextResponse, type NextRequest } from 'next/server'
import { identifyActor, loadItemForActor, getServiceSupabase } from '@/lib/item-auth'
import { sendClientReviewEmail } from '@/lib/email'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const auth = await identifyActor(req)
  if (!auth.ok || !auth.actor) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status || 401 })
  }

  // Only operator (or webhook) can forward
  if (auth.actor.kind === 'client') {
    return NextResponse.json({ error: 'Only the operator can forward to client' }, { status: 403 })
  }

  const itemRes = await loadItemForActor(auth.actor, item_id)
  if (!itemRes.ok || !itemRes.item) {
    return NextResponse.json({ error: itemRes.error || 'Not found' }, { status: itemRes.status || 404 })
  }
  const item = itemRes.item

  // Allow forwarding from in_review or revision_requested (operator regen done, ready for client)
  if (item.status !== 'in_review' && item.status !== 'revision_requested') {
    return NextResponse.json(
      { error: `Cannot forward from status '${item.status}'. Item must be in_review.` },
      { status: 400 },
    )
  }

  const now = new Date().toISOString()
  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('content_items')
    .update({
      status: 'client_review',
      updated_at: now,
    })
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Notify the client via email (fire-and-forget — don't block or fail on email error)
  try {
    const supabase = getServiceSupabase()
    const { data: clientRow } = await supabase
      .from('clients')
      .select('email, name')
      .eq('id', item.client_id)
      .single()

    if (clientRow?.email) {
      sendClientReviewEmail({
        clientName: clientRow.name || 'Your Brand',
        clientEmail: clientRow.email,
        platform: item.platform || 'social',
        contentType: item.content_type || 'post',
        caption: item.caption || '',
      }).then(result => {
        if (!result.sent) console.warn('[forward-to-client] email skipped:', result.error)
      }).catch(err => {
        console.error('[forward-to-client] email error:', err?.message)
      })
    }
  } catch (emailErr: any) {
    console.error('[forward-to-client] email setup error:', emailErr?.message)
  }

  return NextResponse.json({ ok: true, item_id, status: 'client_review' })
}
