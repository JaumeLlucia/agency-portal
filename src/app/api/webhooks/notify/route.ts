/**
 * POST /api/webhooks/notify
 *
 * Called by WF-09, WF-03, WF-10, WF-11 to create operator notifications.
 * Writes to operator_notifications table and returns the notification ID.
 *
 * Body: {
 *   type: string,
 *   item_id?: string,
 *   client_id?: string,
 *   message: string,
 *   link?: string,
 *   data?: object
 * }
 * Returns: { notification_id, type, message }
 */

import { createServiceClient } from '@/lib/supabase-server'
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

function getSupabase() { return createServiceClient() }

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { type, item_id, client_id, message, link, data } = body

  if (!type || !message) {
    return NextResponse.json({ error: 'type and message are required' }, { status: 400 })
  }

  const supabase = getSupabase()

  const { data: notification, error } = await supabase
    .from('operator_notifications')
    .insert({
      type: String(type).slice(0, 100),
      client_id: client_id || null,
      message: String(message).slice(0, 500),
      data: {
        ...(typeof data === 'object' ? data : {}),
        ...(item_id ? { item_id } : {}),
        ...(link ? { link } : {}),
      },
      read: false,
      created_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Opportunistic retention (M4): keep operator_notifications bounded without a
  // cron dependency. Notifications are low-frequency, so pruning on ~10% of
  // writes is enough to hold the table flat. A durable pg_cron job (see
  // PRODUCTION_MVP_PLAN.md) can replace this once enabled.
  if (Math.random() < 0.1) {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    await supabase.from('operator_notifications').delete().lt('created_at', cutoff)
  }

  return NextResponse.json({
    notification_id: notification?.id,
    type,
    message,
  })
}
