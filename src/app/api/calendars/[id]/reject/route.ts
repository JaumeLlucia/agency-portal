/**
 * POST /api/calendars/[id]/reject
 *
 * Called by the dashboard "Reject with feedback" button.
 * Proxies the rejection to WF-02 (Calendar Approval Handler) which runs
 * Claude to regenerate the calendar with the feedback incorporated.
 *
 * If N8N_CALENDAR_WEBHOOK is not configured, returns an error with instructions.
 *
 * Body: { feedback: string }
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id: calendarId } = await params
  const body = await req.json().catch(() => ({}))
  const feedback = String(body.feedback || '').trim().slice(0, 2000)

  if (!feedback) {
    return NextResponse.json({ error: 'feedback is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Read calendar to get client_id
  const { data: calendar, error } = await supabase
    .from('content_calendars')
    .select('client_id, month')
    .eq('id', calendarId)
    .single()

  if (error || !calendar) {
    return NextResponse.json({ error: 'Calendar not found' }, { status: 404 })
  }

  // Update calendar status to indicate rejection feedback is pending
  await supabase
    .from('content_calendars')
    .update({ status: 'draft', feedback, updated_at: new Date().toISOString() })
    .eq('id', calendarId)

  // Forward to WF-02 for Claude regeneration
  const n8nWebhookUrl = process.env.N8N_CALENDAR_WEBHOOK
  if (!n8nWebhookUrl) {
    return NextResponse.json({
      error: 'N8N_CALENDAR_WEBHOOK env var not set. Set it to the WF-02 webhook URL in Vercel.',
    }, { status: 503 })
  }

  try {
    const n8nRes = await fetch(n8nWebhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify({
        calendar_id: calendarId,
        client_id: calendar.client_id,
        action: 'rejected',
        feedback,
      }),
    })

    if (!n8nRes.ok) {
      const errText = await n8nRes.text().catch(() => '')
      return NextResponse.json({ error: `n8n returned ${n8nRes.status}: ${errText}` }, { status: 502 })
    }

    return NextResponse.json({ success: true, message: 'Rejection sent to WF-02 for regeneration.' })
  } catch (err: any) {
    return NextResponse.json({ error: `Failed to reach n8n: ${err.message}` }, { status: 502 })
  }
}
