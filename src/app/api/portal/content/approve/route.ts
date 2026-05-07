/**
 * POST /api/portal/content/approve
 *
 * Client-side wrapper around the content lifecycle endpoints. The client only
 * sees items in `client_review`. From there they can:
 *   - approve → finalize (sets approved + publish_path='client_approved')
 *   - revision → revise content (sets revision_requested + revision_notes)
 *   - discard → discard
 *
 * Body: { item_id: string, action: 'approve' | 'revision' | 'discard', notes?: string }
 *
 * Auth: client session (Clerk). Ownership verified before dispatch.
 */

import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
}

async function callItem(itemId: string, suffix: string, body: Record<string, any> = {}) {
  return fetch(`${appUrl()}/api/content/items/${itemId}/${suffix}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
    },
    body: JSON.stringify(body),
  })
}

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
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .maybeSingle()
  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const item_id = String(body.item_id || '').trim()
  const rawAction = body.action
  const action = ['approve', 'revision', 'revise', 'discard'].includes(rawAction)
    ? (rawAction === 'revise' ? 'revision' : rawAction)
    : 'approve'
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
    .maybeSingle()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  if (item.status !== 'client_review') {
    return NextResponse.json(
      { error: `Item is not awaiting client review (current status: ${item.status})` },
      { status: 400 }
    )
  }

  if (action === 'approve') {
    const r = await callItem(item_id, 'finalize')
    const data = await r.json().catch(() => ({}))
    if (!r.ok) return NextResponse.json({ error: data.error || 'Approve failed' }, { status: r.status })
    return NextResponse.json({ success: true, item_id, status: 'approved', publish_path: data.publish_path })
  }

  if (action === 'discard') {
    const r = await callItem(item_id, 'discard', { reason: notes })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) return NextResponse.json({ error: data.error || 'Discard failed' }, { status: r.status })
    return NextResponse.json({ success: true, item_id, status: 'discarded' })
  }

  // revision request — set revision_requested with notes (operator regen path)
  if (!notes) {
    return NextResponse.json({ error: 'notes are required when requesting a revision' }, { status: 400 })
  }
  const now = new Date().toISOString()
  const { error } = await supabase
    .from('content_items')
    .update({ status: 'revision_requested', revision_notes: notes, updated_at: now })
    .eq('id', item_id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ success: true, item_id, status: 'revision_requested' })
}
