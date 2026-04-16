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

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { type, item_id, client_id, message, link, data } = body

  if (!type || !message) {
    return NextResponse.json({ error: 'type and message are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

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

  return NextResponse.json({
    notification_id: notification?.id,
    type,
    message,
  })
}
