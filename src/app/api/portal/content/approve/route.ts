/**
 * POST /api/portal/content/approve
 *
 * Client reviews fully generated content (caption + image) and either
 * approves it for scheduling or requests a revision.
 *
 * Only acts on items with status = 'client_review' that belong to the
 * authenticated client.
 *
 * Actions:
 *   approve  → status: 'approved'  (item is scheduled at its scheduled_at date)
 *   revision → status: 'revision_requested', revision_notes saved
 *
 * Auth: client session. Ownership verified via clients.client_user_id.
 *
 * Body: { item_id: string, action: 'approve' | 'revision', notes?: string }
 *
 * THESIS NOTE: This is the second human-in-the-loop gate. The client sees
 * the finished piece — image, caption, hashtags, scheduled date — and gives
 * final sign-off. Revisions go back to the operator without client needing
 * to know how to use any generation tooling.
 */

import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  const clerkUser = await currentUser()
  if (!clerkUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const email = clerkUser.emailAddresses[0]?.emailAddress
  if (!email) {
    return NextResponse.json({ error: 'No email' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const item_id = String(body.item_id || '').trim()
  const action = body.action === 'revision' ? 'revision' : 'approve'
  const notes = String(body.notes || '').trim().slice(0, 1000)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  // Verify item belongs to this client and is in client_review
  const { data: item } = await supabase
    .from('content_items')
    .select('id, status, client_id')
    .eq('id', item_id)
    .eq('client_id', client.id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  if (item.status !== 'client_review') {
    return NextResponse.json(
      { error: `Item is not awaiting client review (current status: ${item.status})` },
      { status: 400 }
    )
  }

  const now = new Date().toISOString()

  if (action === 'approve') {
    const { error } = await supabase
      .from('content_items')
      .update({ status: 'approved', updated_at: now })
      .eq('id', item_id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, item_id, status: 'approved' })
  }

  // Revision request
  if (!notes) {
    return NextResponse.json({ error: 'notes are required when requesting a revision' }, { status: 400 })
  }

  const { error } = await supabase
    .from('content_items')
    .update({ status: 'revision_requested', revision_notes: notes, updated_at: now })
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, item_id, status: 'revision_requested' })
}
