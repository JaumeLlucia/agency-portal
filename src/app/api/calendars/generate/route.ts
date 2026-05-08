/**
 * POST /api/calendars/generate
 *
 * HTTP wrapper around generateCalendarForClient() for external callers (n8n, curl).
 * The calendar page server action calls the lib function directly to avoid
 * the self-referencing HTTP timeout issue.
 *
 * Body: { client_id: string, month?: string (YYYY-MM), brief?: string }
 */

import { NextResponse, type NextRequest } from 'next/server'
import { generateCalendarForClient } from '@/lib/generate-calendar'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const { client_id, month, brief } = body

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const result = await generateCalendarForClient({ client_id, month, brief })

  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({
    calendar_id: result.calendar_id,
    month: result.month,
    items_created: result.items_created,
    themes: result.themes,
  })
}
