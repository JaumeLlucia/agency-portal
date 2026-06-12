/**
 * POST /api/calendars/generate
 * Synchronous generation — awaits Claude and returns 200 with the result.
 * max_tokens:4096 keeps Claude Sonnet at ~20-30s, well within maxDuration:60.
 * Errors surface immediately as 500 with a readable message.
 *
 * GET /api/calendars/generate?client_id=X&month=Y
 * Lightweight status check — returns { ready, count } without triggering
 * an RSC refresh. Used by the UI if it ever needs async polling.
 *
 * Body (POST): { client_id, month? (YYYY-MM), brief? }
 */

import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { generateCalendarForClient } from '@/lib/generate-calendar'
import { parseBody, CalendarGenerateSchema } from '@/lib/validate'
import { verifyOperatorAccess } from '@/lib/publish-auth'

export const maxDuration = 300

export async function GET(req: NextRequest) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const client_id = searchParams.get('client_id')
  const month = searchParams.get('month')

  if (!client_id || !month) {
    return NextResponse.json({ error: 'client_id and month required' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { count } = await supabase
    .from('content_items')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', client_id)
    .eq('status', 'draft')
    .not('calendar_id', 'is', null)

  const itemCount = count ?? 0
  return NextResponse.json({ ready: itemCount > 0, count: itemCount })
}

export async function POST(req: NextRequest) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: body, error: validationError } = await parseBody(req, CalendarGenerateSchema)
  if (validationError) return validationError

  const { client_id, month, brief } = body

  const result = await generateCalendarForClient({ client_id, month, brief })

  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    calendar_id: result.calendar_id,
    month: result.month,
    items_created: result.items_created,
    themes: result.themes,
  })
}
