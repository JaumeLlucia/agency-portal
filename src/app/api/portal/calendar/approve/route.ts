/**
 * POST /api/portal/calendar/approve
 *
 * Client-side wrapper around the brief lifecycle endpoints. Dispatches to
 * approve-brief, revise-brief, or discard based on the action.
 *
 * Body: { item_id?: string, month?: string, action?: 'approve' | 'revise' | 'discard', notes?: string }
 *
 * Modes:
 *   item_id + action='approve'  → POST /api/content/items/[id]/approve-brief
 *   item_id + action='revise'   → POST /api/content/items/[id]/revise-brief (notes required)
 *   item_id + action='discard'  → POST /api/content/items/[id]/discard
 *   item_id alone (no action)   → defaults to 'approve' (backward compat)
 *   no item_id + month          → bulk approve all drafts for the month
 *
 * Auth: client session (Clerk). The downstream endpoints verify ownership;
 * this route forwards the user's email-derived authentication.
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
  const month = String(body.month || '').trim()
  const action = ['approve', 'revise', 'discard', 'reject'].includes(body.action)
    ? (body.action === 'reject' ? 'discard' : body.action)
    : 'approve'
  const notes = String(body.notes || '').trim().slice(0, 1500)

  if (item_id) {
    // Verify ownership before dispatch
    const { data: ownItem } = await supabase
      .from('content_items')
      .select('id')
      .eq('id', item_id)
      .eq('client_id', client.id)
      .maybeSingle()
    if (!ownItem) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    if (action === 'revise') {
      if (!notes) {
        return NextResponse.json({ error: 'notes required for revise' }, { status: 400 })
      }
      const r = await callItem(item_id, 'revise-brief', { notes })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) return NextResponse.json({ error: data.error || 'Revise failed' }, { status: r.status })
      return NextResponse.json({ ok: true, action: 'revise', revision_count: data.revision_count })
    }

    if (action === 'discard') {
      const r = await callItem(item_id, 'discard', { reason: notes })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) return NextResponse.json({ error: data.error || 'Discard failed' }, { status: r.status })
      return NextResponse.json({ ok: true, action: 'discard' })
    }

    // approve
    const r = await callItem(item_id, 'approve-brief')
    const data = await r.json().catch(() => ({}))
    if (!r.ok) return NextResponse.json({ error: data.error || 'Approve failed' }, { status: r.status })
    return NextResponse.json({ ok: true, action: 'approve', status: data.status })
  }

  // Bulk approve all drafts for the month
  if (!month) {
    return NextResponse.json({ error: 'month is required for bulk approval (YYYY-MM)' }, { status: 400 })
  }
  const [y, m] = month.split('-').map(Number)
  if (isNaN(y) || isNaN(m)) {
    return NextResponse.json({ error: 'Invalid month format. Use YYYY-MM' }, { status: 400 })
  }
  const firstDay = new Date(y, m - 1, 1).toISOString()
  const lastDay = new Date(y, m, 0, 23, 59, 59, 999).toISOString()

  const { data: drafts } = await supabase
    .from('content_items')
    .select('id')
    .eq('client_id', client.id)
    .eq('status', 'draft')
    .gte('scheduled_at', firstDay)
    .lte('scheduled_at', lastDay)

  let count = 0
  await Promise.all(
    (drafts ?? []).map(async (d: any) => {
      const r = await callItem(d.id, 'approve-brief')
      if (r.ok) count++
    })
  )

  return NextResponse.json({ ok: true, month, approved: count })
}
