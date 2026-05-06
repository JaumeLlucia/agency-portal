/**
 * POST /api/webhooks/save-calendar
 *
 * Called by WF-01 after Claude generates a monthly calendar.
 * Saves the calendar as a draft record and creates content_items for each topic.
 *
 * Body: {
 *   client_id: string,
 *   month: string (YYYY-MM),
 *   themes: string[],
 *   items: Array<{ platform, content_type, pillar, direction, scheduled_at, rationale? }>,
 *   status?: "draft"
 * }
 * Returns: { calendar_id, client_id, items_created }
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'
import {
  isValidTier,
  getPostsPerMonth,
  getDefaultPlatforms,
  sanitizePlatforms,
  ALL_PLATFORMS,
} from '@/lib/tier-config'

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

const VALID_CONTENT_TYPES = ['post', 'story', 'reel', 'carousel']

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { client_id, month, themes, items, status = 'draft' } = body

  if (!client_id || !month || !Array.isArray(items)) {
    return NextResponse.json({ error: 'client_id, month, and items are required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const now = new Date().toISOString()

  // Fetch client tier and platform list to enforce quota
  const { data: clientRow } = await supabase
    .from('clients')
    .select('tier, platforms')
    .eq('id', client_id)
    .single()

  const tier = isValidTier(clientRow?.tier || '') ? clientRow!.tier : 'starter'
  const quota = getPostsPerMonth(tier)
  const allowedPlatforms: string[] = Array.isArray(clientRow?.platforms) && clientRow.platforms.length > 0
    ? clientRow.platforms
    : getDefaultPlatforms(tier)

  // Upsert the calendar summary record
  const { data: calendarData, error: calendarError } = await supabase
    .from('content_calendars')
    .upsert(
      {
        client_id,
        month,
        status,
        themes: Array.isArray(themes) ? themes : [],
        item_count: items.length,
        generated_at: now,
        updated_at: now,
      },
      { onConflict: 'client_id,month' }
    )
    .select('id')
    .single()

  if (calendarError) {
    return NextResponse.json({ error: calendarError.message }, { status: 500 })
  }

  const calendarId = calendarData?.id

  // Delete any existing draft items for this calendar so re-triggering is safe
  await supabase
    .from('content_items')
    .delete()
    .eq('calendar_id', calendarId)
    .eq('status', 'draft')

  // Build content_items from the calendar topics (capped at tier quota)
  const sanitizedItems = items.slice(0, quota).map((item: any) => {
    // Use item platform only if it's in the client's allowed list; else fall back to first allowed
    const platform = allowedPlatforms.includes(item.platform)
      ? item.platform
      : allowedPlatforms[0]
    const content_type = VALID_CONTENT_TYPES.includes(item.content_type) ? item.content_type : 'post'

    return {
      id: crypto.randomUUID(),
      client_id,
      calendar_id: calendarId,
      platform,
      content_type,
      pillar: String(item.pillar || '').trim().slice(0, 100),
      title: String(item.title || '').trim().slice(0, 100),
      direction: String(item.direction || '').trim().slice(0, 2000),
      rationale: String(item.rationale || '').trim().slice(0, 500),
      scheduled_at: item.scheduled_at || now,
      status: 'draft',
      created_at: now,
      updated_at: now,
    }
  })

  if (sanitizedItems.length > 0) {
    const { error: itemsError } = await supabase
      .from('content_items')
      .insert(sanitizedItems)

    if (itemsError) {
      return NextResponse.json({ error: itemsError.message }, { status: 500 })
    }
  }

  // Notify operator a new draft calendar is ready
  try {
    await supabase.from('operator_notifications').insert({
      type: 'calendar_ready',
      client_id,
      message: `New draft calendar for ${month} — ${sanitizedItems.length} items ready for review`,
      data: { calendar_id: calendarId, month, item_count: sanitizedItems.length },
      read: false,
      created_at: now,
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    calendar_id: calendarId,
    client_id,
    month,
    items_created: sanitizedItems.length,
  })
}
