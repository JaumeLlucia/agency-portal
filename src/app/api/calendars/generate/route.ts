/**
 * POST /api/calendars/generate
 * Fire-and-forget. Returns 202 immediately; generation runs inside after()
 * so Vercel keeps the function alive without the browser waiting.
 *
 * GET /api/calendars/generate?client_id=X&month=Y
 * Lightweight poll endpoint. Returns { ready: boolean, count: number } so
 * the client can check whether items have landed without triggering an RSC
 * refresh on every poll cycle.
 *
 * Body (POST): { client_id: string, month?: string (YYYY-MM), brief?: string }
 */

import { after } from 'next/server'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { generateCalendarForClient } from '@/lib/generate-calendar'

export const maxDuration = 60

export async function GET(req: NextRequest) {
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
  const body = await req.json().catch(() => ({}))
  const { client_id, month, brief } = body

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  after(async () => {
    try {
      await generateCalendarForClient({ client_id, month, brief })
    } catch (err: any) {
      console.error('[calendars/generate] generation failed:', err?.message)
    }
  })

  return NextResponse.json({ ok: true, status: 'generating' }, { status: 202 })
}
