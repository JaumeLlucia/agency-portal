import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import CalendarShell from './CalendarShell'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export default async function ClientCalendarPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { month?: string }
}) {
  const supabase = await getSupabase()
  const clientId = params.id

  const now = new Date()
  let year = now.getFullYear()
  let month = now.getMonth()

  if (searchParams.month) {
    const [y, m] = searchParams.month.split('-').map(Number)
    if (!isNaN(y) && !isNaN(m)) { year = y; month = m - 1 }
  }

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0, 23, 59, 59)
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`

  const [clientRes, itemsRes, calendarRes] = await Promise.all([
    supabase.from('clients').select('id, name, tier').eq('id', clientId).single(),
    supabase.from('content_items')
      .select('id, platform, content_type, status, caption, scheduled_at, pillar, title, direction, rationale')
      .eq('client_id', clientId)
      .gte('scheduled_at', firstDay.toISOString())
      .lte('scheduled_at', lastDay.toISOString())
      .order('scheduled_at', { ascending: true }),
    supabase.from('content_calendars')
      .select('id, status, item_count, themes, campaign_direction, monthly_brief, approved_at, generation_triggered_at')
      .eq('client_id', clientId)
      .eq('month', monthKey)
      .maybeSingle(),
  ])

  return (
    <CalendarShell
      clientId={clientId}
      client={clientRes.data}
      items={itemsRes.data || []}
      calendar={calendarRes.data}
      year={year}
      month={month}
      monthKey={monthKey}
    />
  )
}
