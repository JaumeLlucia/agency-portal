/**
 * POST /api/webhooks/bulk-create-items
 *
 * Called by WF-02 Calendar Approval Handler when operator approves a calendar.
 * Creates multiple content_items in a single batch with status=scheduled.
 *
 * Body: {
 *   calendar_id: string,
 *   client_id: string,
 *   items: Array<{
 *     platform, content_type, pillar, direction, scheduled_at, rationale?
 *   }>
 * }
 * Returns: { created: number, item_ids: string[] }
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

const VALID_PLATFORMS = ['instagram', 'linkedin', 'tiktok', 'facebook']
const VALID_CONTENT_TYPES = ['post', 'story', 'reel', 'carousel']

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { calendar_id, client_id, items } = body

  if (!client_id || !Array.isArray(items)) {
    return NextResponse.json({ error: 'client_id and items are required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const now = new Date().toISOString()

  const itemsToInsert = items.slice(0, 60).map((item: any) => {
    const id = crypto.randomUUID()
    const platform = VALID_PLATFORMS.includes(item.platform) ? item.platform : 'instagram'
    const content_type = VALID_CONTENT_TYPES.includes(item.content_type) ? item.content_type : 'post'

    return {
      id,
      client_id,
      platform,
      content_type,
      pillar: String(item.pillar || '').trim().slice(0, 100),
      direction: String(item.direction || '').trim().slice(0, 2000),
      scheduled_at: item.scheduled_at || now,
      status: 'scheduled',
      created_at: now,
      updated_at: now,
    }
  })

  const { error } = await supabase.from('content_items').insert(itemsToInsert)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    created: itemsToInsert.length,
    item_ids: itemsToInsert.map((i) => i.id),
    calendar_id: calendar_id || null,
  })
}
