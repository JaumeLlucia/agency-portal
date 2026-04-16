/**
 * GET /api/calendars/[id]/items
 *
 * Returns all content_items associated with a specific calendar.
 * Used by WF-02 Calendar Approval Handler to fetch items before bulk-creating them.
 *
 * Note: content_items don't have a direct calendar_id FK — we link them via
 * client_id + month range derived from the calendar record.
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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = await getSupabase()

  // First fetch the calendar to get client_id and month
  const { data: calendar, error: calError } = await supabase
    .from('content_calendars')
    .select('client_id, month')
    .eq('id', id)
    .single()

  if (calError || !calendar) {
    return NextResponse.json({ error: 'Calendar not found' }, { status: 404 })
  }

  const [year, mon] = calendar.month.split('-').map(Number)
  const firstDay = new Date(year, mon - 1, 1).toISOString()
  const lastDay = new Date(year, mon, 0, 23, 59, 59, 999).toISOString()

  const { data: items, error } = await supabase
    .from('content_items')
    .select('id, platform, content_type, pillar, direction, scheduled_at, status')
    .eq('client_id', calendar.client_id)
    .gte('scheduled_at', firstDay)
    .lte('scheduled_at', lastDay)
    .order('scheduled_at', { ascending: true })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ items: items || [], calendar_id: id, client_id: calendar.client_id, month: calendar.month })
}
