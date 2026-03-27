/**
 * POST /api/calendars/approve
 *
 * Approves calendar topic drafts, moving them from 'draft' → 'pending_generation'.
 * The process-queue webhook (Workflow 5, every 5 min) picks them up immediately
 * and generates caption + image. The scheduled_at date is preserved as the
 * publish time only — it no longer gates generation.
 *
 * Two modes:
 *   - item_id present → approve a single topic card
 *   - item_id absent  → approve all draft topics for client+month (bulk)
 *
 * Accepts both form submissions (from the calendar page buttons)
 * and JSON (from API calls or future client portal interactions).
 *
 * THESIS NOTE: This is the human-in-the-loop gate between topic planning
 * and content production. Clients review topic cards before any AI generation
 * runs, keeping creative control while removing manual production work.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  // Support both form submissions and JSON bodies
  let client_id = ''
  let month = ''
  let item_id = ''

  const contentType = req.headers.get('content-type') || ''
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const form = await req.formData()
    client_id = String(form.get('client_id') || '').trim()
    month = String(form.get('month') || '').trim()
    item_id = String(form.get('item_id') || '').trim()
  } else {
    const body = await req.json().catch(() => ({}))
    client_id = String(body.client_id || '').trim()
    month = String(body.month || '').trim()
    item_id = String(body.item_id || '').trim()
  }

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const now = new Date().toISOString()

  if (item_id) {
    // Single-item approval
    const { error } = await supabase
      .from('content_items')
      .update({ status: 'pending_generation', updated_at: now })
      .eq('id', item_id)
      .eq('client_id', client_id)
      .eq('status', 'draft')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
  } else {
    // Bulk approval — all draft items for this client in this month
    if (!month) {
      return NextResponse.json({ error: 'month is required for bulk approval (YYYY-MM)' }, { status: 400 })
    }

    const [y, m] = month.split('-').map(Number)
    if (isNaN(y) || isNaN(m)) {
      return NextResponse.json({ error: 'Invalid month format. Use YYYY-MM' }, { status: 400 })
    }

    const firstDay = new Date(y, m - 1, 1).toISOString()
    const lastDay = new Date(y, m, 0, 23, 59, 59, 999).toISOString()

    const { error } = await supabase
      .from('content_items')
      .update({ status: 'pending_generation', updated_at: now })
      .eq('client_id', client_id)
      .eq('status', 'draft')
      .gte('scheduled_at', firstDay)
      .lte('scheduled_at', lastDay)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Mark the calendar summary as approved
    await supabase
      .from('content_calendars')
      .update({ status: 'approved', approved_at: now, updated_at: now })
      .eq('client_id', client_id)
      .eq('month', month)
  }

  // For form submissions, redirect back to the operator calendar
  const referer = req.headers.get('referer') || `/clients/${client_id}/calendar?month=${month}`
  return NextResponse.redirect(referer, { status: 303 })
}
