import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual, createHmac } from 'crypto'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  try {
    return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
  } catch {
    return false
  }
}

/**
 * POST /api/webhooks/calendar-ready
 *
 * Called by n8n Workflow 1 (Monthly Calendar Generation).
 * Receives a 30-day content plan and saves it as content_items with status='draft'.
 * Operator is notified via a dashboard badge to review & approve the calendar.
 *
 * Body:
 * {
 *   client_id: string,
 *   month: string,          // "2026-04"
 *   year: number,
 *   calendar_items: [
 *     {
 *       platform: string,
 *       content_type: string,
 *       pillar: string,
 *       scheduled_at: string, // ISO date
 *       direction: string,    // brief for this post
 *     }
 *   ]
 * }
 */
export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()

  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const month = String(body.month || '').trim().slice(0, 7)   // "2026-04"
  const calendar_items = body.calendar_items

  if (!client_id || !month || !Array.isArray(calendar_items) || calendar_items.length === 0) {
    return NextResponse.json({ error: 'client_id, month, and calendar_items are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Verify the client exists and is active
  const { data: client, error: clientErr } = await supabase
    .from('clients')
    .select('id, name, tier, status')
    .eq('id', client_id)
    .eq('status', 'active')
    .single()

  if (clientErr || !client) {
    return NextResponse.json({ error: 'Client not found or not active' }, { status: 404 })
  }

  // Delete any existing draft items for this client/month (idempotent re-runs)
  const monthStart = `${month}-01`
  const [year, mon] = month.split('-').map(Number)
  const nextMonth = mon === 12 ? `${year + 1}-01-01` : `${year}-${String(mon + 1).padStart(2, '0')}-01`

  await supabase
    .from('content_items')
    .delete()
    .eq('client_id', client_id)
    .eq('status', 'draft')
    .gte('scheduled_at', monthStart)
    .lt('scheduled_at', nextMonth)

  // Insert new calendar items
  const sanitizedItems = calendar_items.slice(0, 60).map((item: any) => ({
    client_id,
    platform: String(item.platform || '').trim().slice(0, 30),
    content_type: String(item.content_type || 'post').trim().slice(0, 30),
    pillar: String(item.pillar || '').trim().slice(0, 100),
    direction: String(item.direction || '').trim().slice(0, 500),
    scheduled_at: item.scheduled_at ? new Date(item.scheduled_at).toISOString() : null,
    status: 'draft',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }))

  const { error: insertError } = await supabase
    .from('content_items')
    .insert(sanitizedItems)

  if (insertError) {
    console.error('Calendar insert error:', insertError)
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // Create a calendar record for operator review tracking
  await supabase
    .from('content_calendars')
    .upsert({
      client_id,
      month,
      status: 'pending_review',
      item_count: sanitizedItems.length,
      generated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'client_id,month' })

  // Create a notification for the operator dashboard
  await supabase
    .from('operator_notifications')
    .insert({
      type: 'calendar_ready',
      client_id,
      message: `Calendar ready for ${client.name} — ${sanitizedItems.length} items for ${month}`,
      data: { month, item_count: sanitizedItems.length },
      read: false,
      created_at: new Date().toISOString(),
    })
    .select()
    // Ignore if table doesn't exist yet (graceful degradation)
    .maybeSingle()

  return NextResponse.json({
    success: true,
    client_id,
    month,
    items_created: sanitizedItems.length,
  })
}