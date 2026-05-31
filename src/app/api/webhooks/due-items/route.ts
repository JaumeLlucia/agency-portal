/**
 * GET /api/webhooks/due-items
 *
 * Called by WF-03 Daily Generation Queue every day at 08:00.
 * Returns content_items with status=scheduled whose scheduled_at is today or earlier.
 * Does NOT change item status — WF-03 updates each item individually after routing.
 *
 * Returns: { items: [{ id, client_id, content_type, platform, pillar, direction, scheduled_at }] }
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

export async function GET(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = getSupabase()

  // Items due today or earlier that are still in scheduled state
  const { data: items, error } = await supabase
    .from('content_items')
    .select('id, client_id, content_type, platform, pillar, direction, scheduled_at')
    .eq('status', 'scheduled')
    .lte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(50)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ items: items || [] })
}
