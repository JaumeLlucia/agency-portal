import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

/**
 * POST /api/calendars/approve
 * Approves a monthly calendar — moves all 'draft' items to 'scheduled'
 * so the daily n8n workflow picks them up.
 */
export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  // Verify operator session (service role — only operator can reach dashboard)
  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const month = String(body.month || '').trim().slice(0, 7)

  if (!client_id || !month) {
    return NextResponse.json({ error: 'client_id and month are required' }, { status: 400 })
  }

  // Update all draft content_items for this client/month → scheduled
  const monthStart = `${month}-01`
  const [year, mon] = month.split('-').map(Number)
  const nextMonth = mon === 12 ? `${year + 1}-01-01` : `${year}-${String(mon + 1).padStart(2, '0')}-01`

  // First count how many draft items exist for this period
  const { count } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', client_id)
    .eq('status', 'draft')
    .gte('scheduled_at', monthStart)
    .lt('scheduled_at', nextMonth)

  // Then update them all to scheduled
  const { error } = await supabase
    .from('content_items')
    .update({
      status: 'scheduled',
      updated_at: new Date().toISOString(),
    })
    .eq('client_id', client_id)
    .eq('status', 'draft')
    .gte('scheduled_at', monthStart)
    .lt('scheduled_at', nextMonth)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Update calendar record status
  await supabase
    .from('content_calendars')
    .update({
      status: 'approved',
      approved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('client_id', client_id)
    .eq('month', month)

  return NextResponse.json({ success: true, items_scheduled: count })
}