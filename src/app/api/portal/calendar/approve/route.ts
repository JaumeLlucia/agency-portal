/**
 * POST /api/portal/calendar/approve
 *
 * Client pre-approves topic cards (draft content_items) before any content
 * is generated. Moves items from 'draft' → 'pending_generation', which the
 * process-queue n8n workflow picks up every 5 minutes to generate captions
 * and images automatically.
 *
 * Two modes:
 *   item_id present → approve or reject a single topic card
 *   item_id absent  → bulk approve all drafts for client+month
 *
 * Auth: client session. Ownership verified via clients.client_user_id.
 *
 * Body: { item_id?: string, month?: string, action?: 'approve' | 'reject' }
 * Default action is 'approve'.
 *
 * THESIS NOTE: This is the first human-in-the-loop gate. The client sees
 * topic titles and creative briefs, not finished content. This preserves
 * brand direction while removing manual production work.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('client_user_id', user.id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const item_id = String(body.item_id || '').trim()
  const month = String(body.month || '').trim()
  const action = body.action === 'reject' ? 'reject' : 'approve'
  const now = new Date().toISOString()

  if (item_id) {
    // Single-item approve or reject
    const newStatus = action === 'reject' ? 'rejected' : 'pending_generation'
    const { error } = await supabase
      .from('content_items')
      .update({ status: newStatus, updated_at: now })
      .eq('id', item_id)
      .eq('client_id', client.id)
      .eq('status', 'draft')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, item_id, action })
  }

  // Bulk approve — all drafts for client in this month
  if (!month) {
    return NextResponse.json({ error: 'month is required for bulk approval (YYYY-MM)' }, { status: 400 })
  }

  const [y, m] = month.split('-').map(Number)
  if (isNaN(y) || isNaN(m)) {
    return NextResponse.json({ error: 'Invalid month format. Use YYYY-MM' }, { status: 400 })
  }

  const firstDay = new Date(y, m - 1, 1).toISOString()
  const lastDay = new Date(y, m, 0, 23, 59, 59, 999).toISOString()

  const { error, count } = await supabase
    .from('content_items')
    .update({ status: 'pending_generation', updated_at: now })
    .eq('client_id', client.id)
    .eq('status', 'draft')
    .gte('scheduled_at', firstDay)
    .lte('scheduled_at', lastDay)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Mark calendar summary as approved
  await supabase
    .from('content_calendars')
    .update({ status: 'approved', approved_at: now, updated_at: now })
    .eq('client_id', client.id)
    .eq('month', month)

  return NextResponse.json({ success: true, month, approved: count ?? 'all drafts' })
}
