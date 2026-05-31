/**
 * POST /api/webhooks/run-all-learnings
 *
 * Called by n8n every Monday. Iterates over all active clients and triggers
 * brand learning extraction for each via /api/brand/extract-learnings.
 *
 * Each client's call is rate-limited by extract-learnings itself (24h cooldown)
 * so duplicate runs are safe.
 *
 * Returns: { processed: N, results: [{ client_id, name, success, skipped, detail }] }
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

  const supabase = getSupabase()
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

  const results: { client_id: string; name: string; success: boolean; skipped: boolean; detail: unknown }[] = []

  for (const client of clients) {
    try {
      const res = await fetch(`${appUrl}/api/brand/extract-learnings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': secret,
        },
        body: JSON.stringify({ client_id: client.id }),
      })
      const data = await res.json()
      results.push({
        client_id: client.id,
        name: client.name,
        success: data.success ?? false,
        skipped: data.skipped ?? false,
        detail: data,
      })
    } catch (err) {
      results.push({ client_id: client.id, name: client.name, success: false, skipped: false, detail: String(err) })
    }
  }

  return NextResponse.json({
    success: true,
    processed: clients.length,
    results,
  })
}
