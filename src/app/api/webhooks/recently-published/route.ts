/**
 * POST /api/webhooks/recently-published
 *
 * Called by WF-14 Post-Publication Analytics.
 * Returns content_items published in the last N hours.
 *
 * Body: { hours_ago: number } (default 48)
 * Returns: [{ id, client_id, platform, platform_post_id, published_at }]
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
  const hoursAgo = Math.min(Math.max(parseInt(body.hours_ago) || 48, 1), 168) // clamp 1h-7d

  const since = new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString()

  const supabase = getSupabase()

  const { data: items, error } = await supabase
    .from('content_items')
    .select('id, client_id, platform, metadata, published_at')
    .eq('status', 'published')
    .gte('published_at', since)
    .order('published_at', { ascending: false })
    .limit(100)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Extract platform_post_id from metadata if stored there
  const enriched = (items || []).map((item) => ({
    ...item,
    platform_post_id: item.metadata?.platform_post_id || null,
  }))

  return NextResponse.json(enriched)
}
