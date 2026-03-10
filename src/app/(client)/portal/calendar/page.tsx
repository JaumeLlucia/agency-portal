import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export default async function ClientCalendarPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const { data: client } = await supabase
    .from('clients')
    .select('id, name')
    .eq('client_user_id', user!.id)
    .single()

  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)

  const { data: items } = await supabase
    .from('content_items')
    .select('id, platform, content_type, status, caption, image_url, scheduled_at')
    .eq('client_id', client!.id)
    .gte('scheduled_at', firstDay.toISOString())
    .lte('scheduled_at', lastDay.toISOString())
    .order('scheduled_at', { ascending: true })

  // Build calendar grid
  const daysInMonth = lastDay.getDate()
  const startDow = firstDay.getDay() // 0 = Sunday

  const PLATFORM_COLORS: Record<string, string> = {
    instagram: '#C4956A',
    linkedin: '#8AA8D4',
    tiktok: '#8DB4A0',
    facebook: '#7B8EC8',
    twitter: '#6BB5C8',
  }

  const STATUS_COLORS: Record<string, string> = {
    in_review: '#C4956A',
    approved: '#8DB4A0',
    published: '#8DB4A0',
    revision_requested: '#e87461',
    generated: '#8AA8D4',
  }

  const monthName = firstDay.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })

  // Group items by day
  const itemsByDay: Record<number, typeof items> = {}
  items?.forEach(item => {
    if (!item.scheduled_at) return
    const day = new Date(item.scheduled_at).getDate()
    if (!itemsByDay[day]) itemsByDay[day] = []
    itemsByDay[day]!.push(item)
  })

  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - startDow + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '40px 24px' }}>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <h1 style={{ fontSize: '22px', fontWeight: '400', textTransform: 'capitalize' }}>{monthName}</h1>
        <div style={{ display: 'flex', gap: '16px' }}>
          {Object.entries(PLATFORM_COLORS).map(([platform, color]) => (
            <div key={platform} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} />
              <span style={{ fontSize: '11px', color: '#555', textTransform: 'capitalize' }}>{platform}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Day headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '4px' }}>
        {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => (
          <div key={d} style={{ fontSize: '11px', color: '#444', textAlign: 'center', padding: '8px 0', letterSpacing: '1px' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
        {cells.map((day, i) => {
          const isToday = day === now.getDate()
          const dayItems = day ? itemsByDay[day] || [] : []

          return (
            <div key={i} style={{
              minHeight: '100px',
              background: day ? '#141414' : 'transparent',
              border: day ? `1px solid ${isToday ? '#3a3a3a' : '#1e1e1e'}` : 'none',
              borderRadius: '8px',
              padding: '8px',
              position: 'relative',
            }}>
              {day && (
                <>
                  <div style={{
                    fontSize: '12px',
                    color: isToday ? '#f0ede6' : '#444',
                    fontWeight: isToday ? '600' : '400',
                    marginBottom: '6px',
                    width: '22px', height: '22px',
                    borderRadius: '50%',
                    background: isToday ? '#2a2a2a' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {day}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {dayItems.map((item: any) => (
                      <div key={item.id} style={{
                        fontSize: '10px',
                        padding: '3px 6px',
                        borderRadius: '3px',
                        background: `${PLATFORM_COLORS[item.platform] || '#555'}22`,
                        color: PLATFORM_COLORS[item.platform] || '#555',
                        border: `1px solid ${PLATFORM_COLORS[item.platform] || '#555'}33`,
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                        cursor: 'default',
                      }}
                      title={item.caption || item.content_type}
                      >
                        {item.content_type}
                        {item.status === 'published' && ' ✓'}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* Legend */}
      <div style={{ marginTop: '24px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        {Object.entries(STATUS_COLORS).map(([status, color]) => (
          <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: color }} />
            <span style={{ fontSize: '11px', color: '#444', textTransform: 'capitalize' }}>{status.replace('_', ' ')}</span>
          </div>
        ))}
      </div>

    </div>
  )
}