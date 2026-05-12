/**
 * POST /api/webhooks/generate-all-calendars
 *
 * Called by n8n on the 1st of each month. Iterates over all active clients
 * and triggers calendar generation for each one via /api/webhooks/generate-calendar.
 *
 * This wrapper exists so n8n only needs to make a single HTTP call —
 * no looping, no split nodes, no credentials needed in n8n.
 *
 * Returns: { processed: N, results: [{ client_id, name, success, items_created }] }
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

  const supabase = await getSupabase()
  const { data: clients, error } = await supabase
    .from('clients')
    .select('id, name')
    .eq('status', 'active')
    .order('created_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!clients || clients.length === 0) {
    return NextResponse.json({ success: true, processed: 0, message: 'No active clients' })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''

  // Run all clients in parallel — each generate-calendar call is its own Vercel
  // function invocation with a full 60s budget. Sequential was causing timeouts
  // once client count grew past 2 (Grosso + La_Fabrica ate the budget before Goiko).
  const settled = await Promise.allSettled(
    clients.map(async (client) => {
      const res = await fetch(`${appUrl}/api/webhooks/generate-calendar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': secret,
        },
        body: JSON.stringify({ client_id: client.id }),
      })
      const data = await res.json()
      return { client_id: client.id, name: client.name, success: data.success ?? false, detail: data }
    })
  )

  const results = settled.map((r, i) =>
    r.status === 'fulfilled'
      ? r.value
      : { client_id: clients[i].id, name: clients[i].name, success: false, detail: String((r as PromiseRejectedResult).reason) }
  )

  return NextResponse.json({
    success: true,
    processed: clients.length,
    results,
  })
}
