import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Link from 'next/link'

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

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#C4956A',
  linkedin: '#8AA8D4',
  tiktok: '#8DB4A0',
  facebook: '#7B8EC8',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#3a3a3a',
  scheduled: '#8AA8D4',
  in_review: '#C4956A',
  approved: '#8DB4A0',
  published: '#8DB4A0',
  failed: '#e87461',
}

export default async function ClientCalendarOperatorPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { month?: string }
}) {
  const supabase = await getSupabase()
  const clientId = params.id

  // Determine which month to display
  const now = new Date()
  let year = now.getFullYear()
  let month = now.getMonth()

  if (searchParams.month) {
    const [y, m] = searchParams.month.split('-').map(Number)
    if (!isNaN(y) && !isNaN(m)) { year = y; month = m - 1 }
  }

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`

  const [clientRes, itemsRes, calendarRes] = await Promise.all([
    supabase.from('clients').select('id, name, tier').eq('id', clientId).single(),
    supabase.from('content_items')
      .select('id, platform, content_type, status, caption, scheduled_at, pillar')
      .eq('client_id', clientId)
      .gte('scheduled_at', firstDay.toISOString())
      .lte('scheduled_at', lastDay.toISOString())
      .order('scheduled_at', { ascending: true }),
    supabase.from('content_calendars')
      .select('status, item_count, approved_at')
      .eq('client_id', clientId)
      .eq('month', monthKey)
      .maybeSingle(),
  ])

  const client = clientRes.data
  const items = itemsRes.data || []
  const calendar = calendarRes.data

  // Group items by day
  const itemsByDay: Record<number, typeof items> = {}
  items.forEach(item => {
    if (!item.scheduled_at) return
    const day = new Date(item.scheduled_at).getDate()
    if (!itemsByDay[day]) itemsByDay[day] = []
    itemsByDay[day].push(item)
  })

  const daysInMonth = lastDay.getDate()
  const startDow = firstDay.getDay()
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - startDow + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

  const monthName = firstDay.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })

  // Prev/Next month params
  const prevDate = new Date(year, month - 1, 1)
  const nextDate = new Date(year, month + 1, 1)
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`
  const nextMonth = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`

  const hasDraftItems = items.some(i => i.status === 'draft')
  const calendarApproved = calendar?.status === 'approved'

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/dashboard" style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← Dashboard</Link>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <Link href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>{client?.name}</Link>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '13px' }}>Calendar</span>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {hasDraftItems && !calendarApproved && (
            <form action="/api/calendars/approve" method="POST">
              <input type="hidden" name="client_id" value={clientId} />
              <input type="hidden" name="month" value={monthKey} />
              <button
                type="submit"
                style={{
                  padding: '8px 18px', background: '#f0ede6', color: '#0f0f0f',
                  border: 'none', borderRadius: '8px', fontSize: '13px',
                  fontWeight: '500', cursor: 'pointer',
                }}
              >
                ✓ Approve calendar
              </button>
            </form>
          )}
          {calendarApproved && (
            <span style={{ fontSize: '12px', color: '#8DB4A0', padding: '6px 12px', background: '#1a2a1a', border: '1px solid #2a4a2a', borderRadius: '6px' }}>
              Calendar approved
            </span>
          )}
          <Link
            href={`/clients/${clientId}/content/new`}
            style={{
              padding: '8px 16px', background: 'transparent', border: '1px solid #2a2a2a',
              borderRadius: '8px', color: '#888', fontSize: '13px', textDecoration: 'none',
            }}
          >
            + Add post
          </Link>
        </div>
      </div>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>

        {/* Month navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <Link href={`?month=${prevMonth}`} style={{ color: '#444', fontSize: '20px', textDecoration: 'none', lineHeight: 1 }}>‹</Link>
            <h1 style={{ fontSize: '20px', fontWeight: '400', textTransform: 'capitalize', margin: 0 }}>{monthName}</h1>
            <Link href={`?month=${nextMonth}`} style={{ color: '#444', fontSize: '20px', textDecoration: 'none', lineHeight: 1 }}>›</Link>
          </div>

          {/* Stats */}
          <div style={{ display: 'flex', gap: '20px' }}>
            {[
              { label: 'Total', count: items.length, color: '#555' },
              { label: 'Draft', count: items.filter(i => i.status === 'draft').length, color: '#555' },
              { label: 'Review', count: items.filter(i => i.status === 'in_review').length, color: '#C4956A' },
              { label: 'Approved', count: items.filter(i => i.status === 'approved').length, color: '#8DB4A0' },
              { label: 'Published', count: items.filter(i => i.status === 'published').length, color: '#8DB4A0' },
            ].map(({ label, count, color }) => (
              <div key={label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '18px', fontWeight: '300', color }}>{count}</div>
                <div style={{ fontSize: '10px', color: '#333', letterSpacing: '1px' }}>{label.toUpperCase()}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Day headers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px', marginBottom: '3px' }}>
          {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => (
            <div key={d} style={{ fontSize: '11px', color: '#333', textAlign: 'center', padding: '8px 0', letterSpacing: '1px' }}>{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px' }}>
          {cells.map((day, i) => {
            const isToday = day === now.getDate() && month === now.getMonth() && year === now.getFullYear()
            const dayItems = day ? (itemsByDay[day] || []) : []

            return (
              <div key={i} style={{
                minHeight: '110px',
                background: day ? '#141414' : 'transparent',
                border: day ? `1px solid ${isToday ? '#3a3a3a' : '#1e1e1e'}` : 'none',
                borderRadius: '6px', padding: '6px',
              }}>
                {day && (
                  <>
                    <div style={{
                      fontSize: '12px',
                      color: isToday ? '#f0ede6' : '#333',
                      fontWeight: isToday ? '600' : '400',
                      marginBottom: '6px',
                      width: '20px', height: '20px',
                      borderRadius: '50%',
                      background: isToday ? '#2a2a2a' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {day}
                    </div>

                    {dayItems.map(item => (
                      <Link
                        key={item.id}
                        href={`/clients/${clientId}/content/${item.id}`}
                        style={{
                          display: 'block', marginBottom: '3px',
                          padding: '3px 6px', borderRadius: '4px',
                          background: `${PLATFORM_COLORS[item.platform] || '#555'}15`,
                          borderLeft: `2px solid ${PLATFORM_COLORS[item.platform] || '#555'}`,
                          textDecoration: 'none',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '10px', color: PLATFORM_COLORS[item.platform] || '#555', textTransform: 'capitalize' }}>
                            {item.platform.slice(0, 2).toUpperCase()} · {item.content_type}
                          </span>
                          <span style={{
                            width: '5px', height: '5px', borderRadius: '50%',
                            background: STATUS_COLORS[item.status] || '#555',
                            display: 'inline-block',
                          }} />
                        </div>
                        {item.pillar && (
                          <div style={{ fontSize: '9px', color: '#444', marginTop: '1px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                            {item.pillar}
                          </div>
                        )}
                      </Link>
                    ))}
                  </>
                )}
              </div>
            )
          })}
        </div>

        {/* Legend */}
        <div style={{ marginTop: '24px', display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', color: '#333' }}>PLATFORMS:</span>
          {Object.entries(PLATFORM_COLORS).map(([p, c]) => (
            <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: c }} />
              <span style={{ fontSize: '11px', color: '#555', textTransform: 'capitalize' }}>{p}</span>
            </div>
          ))}
          <span style={{ fontSize: '11px', color: '#333', marginLeft: '12px' }}>STATUS:</span>
          {Object.entries(STATUS_COLORS).slice(0, 5).map(([s, c]) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: c }} />
              <span style={{ fontSize: '11px', color: '#555', textTransform: 'capitalize' }}>{s.replace('_', ' ')}</span>
            </div>
          ))}
        </div>

      </div>
    </div>
  )
}