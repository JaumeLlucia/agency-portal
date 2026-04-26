/**
 * POST /api/calendars/[id]/activate
 *
 * Called by the dashboard "Approve & start generation" button.
 * Activates all draft content_items for this calendar and immediately
 * queues them for generation — content is created the same day, not at 8am.
 *
 * Steps:
 *  1. Set all draft items for this calendar_id → pending_generation
 *  2. Update content_calendars: status=approved, timestamps
 *  3. Call process-queue to start the first batch immediately
 *
 * Auth: webhook secret (so the operator dashboard server action can call it)
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: calendarId } = await params
  const now = new Date().toISOString()
  const supabase = await getSupabase()

  // 1. Activate all draft items belonging to this calendar
  const { data: activatedItems, error: itemsError } = await supabase
    .from('content_items')
    .update({ status: 'pending_generation', updated_at: now })
    .eq('calendar_id', calendarId)
    .eq('status', 'draft')
    .select('id')

  if (itemsError) {
    return NextResponse.json({ error: itemsError.message }, { status: 500 })
  }

  const itemsActivated = activatedItems?.length ?? 0

  // 2. Mark the calendar as approved
  const { error: calError } = await supabase
    .from('content_calendars')
    .update({
      status: 'approved',
      approved_at: now,
      generation_triggered_at: now,
      updated_at: now,
    })
    .eq('id', calendarId)

  if (calError) {
    return NextResponse.json({ error: calError.message }, { status: 500 })
  }

  // 3. Kick off the first generation batch immediately (fire-and-forget)
  // process-queue is called every 5 min by n8n; this triggers the first run now
  try {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
    await fetch(`${appUrl}/api/webhooks/process-queue`, {
      method: 'POST',
      headers: {
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    })
  } catch {
    // Non-critical — n8n will pick up remaining items on next 5-min cycle
  }

  return NextResponse.json({
    success: true,
    calendar_id: calendarId,
    items_activated: itemsActivated,
    message: `${itemsActivated} items queued for generation. First batch starting now.`,
  })
}
