/**
 * GET /api/webhooks/client-brief?client_id=X&month=YYYY-MM
 *
 * Called by WF-01 before generating the monthly calendar.
 * Returns the client's campaign_direction (submitted from portal home) and
 * monthly_brief (editable by operator + client from the calendar page).
 *
 * Both fields are injected into Claude's calendar generation prompt so the
 * content plan reflects the client's actual goals for that month.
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

export async function GET(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const client_id = searchParams.get('client_id')
  const month = searchParams.get('month')

  if (!client_id || !month) {
    return NextResponse.json({ error: 'client_id and month are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const [calendarResult, brandResult, revisionsResult] = await Promise.all([
    supabase
      .from('content_calendars')
      .select('campaign_direction, monthly_brief')
      .eq('client_id', client_id)
      .eq('month', month)
      .maybeSingle(),

    supabase
      .from('brand_profiles')
      .select('learned_preferences')
      .eq('client_id', client_id)
      .maybeSingle(),

    // Last 45 days of revision feedback — captures current + previous month
    supabase
      .from('content_items')
      .select('platform, content_type, revision_notes')
      .eq('client_id', client_id)
      .not('revision_notes', 'is', null)
      .gte('updated_at', new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString())
      .order('updated_at', { ascending: false })
      .limit(10),
  ])

  const revisionSummary = (revisionsResult.data || [])
    .filter((i: any) => i.revision_notes?.trim())
    .map((i: any) => `[${i.platform} ${i.content_type}]: ${i.revision_notes}`)
    .join('\n') || null

  return NextResponse.json({
    campaign_direction: calendarResult.data?.campaign_direction || null,
    monthly_brief: calendarResult.data?.monthly_brief || null,
    learned_preferences: brandResult.data?.learned_preferences || null,
    revision_summary: revisionSummary,
  })
}
