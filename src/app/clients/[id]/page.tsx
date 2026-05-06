import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import InviteButton from './InviteButton'
import {
  TIER_CONFIG,
  ALL_PLATFORMS,
  PLATFORM_LABELS,
  isValidTier,
  sanitizePlatforms,
  getDefaultPlatforms,
} from '@/lib/tier-config'

async function changeTier(formData: FormData) {
  'use server'
  const clientId = formData.get('client_id') as string
  const tier = formData.get('tier') as string
  if (!clientId || !tier) return
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  await supabase.from('clients')
    .update({ tier, updated_at: new Date().toISOString() })
    .eq('id', clientId)
  redirect(`/clients/${clientId}`)
}

async function changeStatus(formData: FormData) {
  'use server'
  const clientId = formData.get('client_id') as string
  const status = formData.get('status') as string
  if (!clientId || !status) return
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  await supabase.from('clients')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', clientId)
  redirect(`/clients/${clientId}`)
}

async function changePlatforms(formData: FormData) {
  'use server'
  const clientId = formData.get('client_id') as string
  const tier = formData.get('tier') as string
  const selected = formData.getAll('platforms') as string[]
  if (!clientId) return
  const resolvedTier = isValidTier(tier) ? tier : 'starter'
  const platforms = sanitizePlatforms(selected, resolvedTier)
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  await supabase.from('clients')
    .update({ platforms, updated_at: new Date().toISOString() })
    .eq('id', clientId)
  redirect(`/clients/${clientId}`)
}

async function changeEmail(formData: FormData) {
  'use server'
  const clientId = formData.get('client_id') as string
  const email = (formData.get('email') as string || '').trim().slice(0, 200)
  if (!clientId) return
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (email && !emailRegex.test(email)) return
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  await supabase.from('clients')
    .update({ email: email || null, updated_at: new Date().toISOString() })
    .eq('id', clientId)
  redirect(`/clients/${clientId}`)
}

async function deleteClient(formData: FormData) {
  'use server'
  const id = formData.get('client_id') as string
  if (!id) return
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  await supabase.from('content_items').delete().eq('client_id', id)
  await supabase.from('brand_profiles').delete().eq('client_id', id)
  await supabase.from('clients').delete().eq('id', id)
  redirect('/dashboard')
}

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    }
  )

  const { data: client, error: clientError } = await supabase
    .from('clients')
    .select('*')
    .eq('id', id)
    .single()

  if (!client) {
    return (
      <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: '480px', padding: '40px' }}>
          <div style={{ fontSize: '13px', color: '#e87461', marginBottom: '8px' }}>Client not found</div>
          <div style={{ fontSize: '11px', color: '#444', marginBottom: '20px', fontFamily: 'monospace' }}>
            {clientError?.message || 'No client with this ID'}
          </div>
          <a href="/dashboard" style={{ fontSize: '13px', color: '#666', textDecoration: 'none', padding: '10px 20px', border: '1px solid #2a2a2a', borderRadius: '8px' }}>
            ← Back to dashboard
          </a>
        </div>
      </div>
    )
  }

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('id, brand_voice, content_pillars')
    .eq('client_id', id)
    .single()

  const { data: contentItems } = await supabase
    .from('content_items')
    .select('id, platform, content_type, status, caption, image_url, created_at, scheduled_at')
    .eq('client_id', id)
    .order('status', { ascending: true })   // in_review sorts before scheduled
    .order('scheduled_at', { ascending: true })
    .limit(50)

  // Mini calendar: current month items by day
  const now = new Date()
  const calYear = now.getFullYear()
  const calMonth = now.getMonth()
  const firstOfMonth = new Date(calYear, calMonth, 1)
  const lastOfMonth = new Date(calYear, calMonth + 1, 0, 23, 59, 59)
  const { data: calendarItems } = await supabase
    .from('content_items')
    .select('scheduled_at, platform, status')
    .eq('client_id', id)
    .gte('scheduled_at', firstOfMonth.toISOString())
    .lte('scheduled_at', lastOfMonth.toISOString())

  // Build day → platforms map
  const dayMap: Record<number, string[]> = {}
  for (const item of calendarItems || []) {
    if (!item.scheduled_at) continue
    const d = new Date(item.scheduled_at).getDate()
    if (!dayMap[d]) dayMap[d] = []
    dayMap[d].push(item.platform || 'unknown')
  }

  const { count: publishedCount } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', id)
    .eq('status', 'published')

  const { count: reviewCount } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', id)
    .eq('status', 'in_review')

  // Monthly usage for tier enforcement display
  const startOfMonth = new Date()
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)
  const { count: monthlyCount } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', id)
    .gte('created_at', startOfMonth.toISOString())

  const rawTier = (client.tier as string) || ''
  const resolvedTier: import('@/lib/tier-config').Tier = isValidTier(rawTier) ? rawTier : 'starter'
  const tierLimit = TIER_CONFIG[resolvedTier].posts_per_month
  const clientPlatforms: string[] = Array.isArray(client.platforms) && client.platforms.length > 0
    ? client.platforms
    : getDefaultPlatforms(resolvedTier)

  const STATUS_COLORS: Record<string, string> = {
    in_review: '#C4956A',
    approved: '#8DB4A0',
    published: '#8DB4A0',
    revision_requested: '#e87461',
    generated: '#8AA8D4',
    rejected: '#555',
  }

  const TIER_COLORS: Record<string, string> = {
    starter: '#8AA8D4',
    growth: '#C4956A',
    pro: '#8DB4A0',
  }

  const card = {
    background: '#141414',
    border: '1px solid #1e1e1e',
    borderRadius: '12px',
    padding: '24px',
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '16px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/dashboard" style={{ fontSize: '13px', color: '#555', textDecoration: 'none' }}>← Dashboard</Link>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '14px', fontWeight: '500' }}>{client.name}</span>
          <span style={{
            fontSize: '10px', padding: '2px 8px', borderRadius: '3px',
            background: `${TIER_COLORS[client.tier] || '#555'}22`,
            color: TIER_COLORS[client.tier] || '#555',
            border: `1px solid ${TIER_COLORS[client.tier] || '#555'}44`,
            textTransform: 'capitalize' as const,
          }}>
            {client.tier}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Link href={`/clients/${id}/brand`} style={{
            fontSize: '12px', color: '#666', textDecoration: 'none',
            padding: '7px 14px', border: '1px solid #2a2a2a', borderRadius: '6px',
          }}>
            Brand profile
          </Link>
          <Link href={`/clients/${id}/connections`} style={{
            fontSize: '12px', color: '#666', textDecoration: 'none',
            padding: '7px 14px', border: '1px solid #2a2a2a', borderRadius: '6px',
          }}>
            Connections
          </Link>
          <Link href={`/clients/${id}/calendar`} style={{
            fontSize: '12px', color: '#666', textDecoration: 'none',
            padding: '7px 14px', border: '1px solid #2a2a2a', borderRadius: '6px',
          }}>
            Calendar
          </Link>
          <Link href={`/clients/${id}/content/new`} style={{
            fontSize: '12px', color: '#0f0f0f', textDecoration: 'none',
            padding: '7px 14px', background: '#f0ede6', borderRadius: '6px', fontWeight: '500',
          }}>
            + New content
          </Link>
        </div>
      </div>

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '32px' }}>
          {[
            { label: 'Published', value: publishedCount || 0, color: '#8DB4A0' },
            { label: 'In review', value: reviewCount || 0, color: '#C4956A' },
            { label: 'Total created', value: contentItems?.length || 0, color: '#8AA8D4' },
            { label: 'This month', value: `${monthlyCount || 0}/${tierLimit}`, color: (monthlyCount || 0) >= tierLimit ? '#e87461' : '#8AA8D4' },
          ].map(stat => (
            <div key={stat.label} style={{ ...card, textAlign: 'center' as const }}>
              <div style={{ fontSize: '26px', fontWeight: '300', color: stat.color }}>{stat.value}</div>
              <div style={{ fontSize: '11px', color: '#555', marginTop: '4px', letterSpacing: '1px', textTransform: 'uppercase' as const }}>{stat.label}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>

          {/* Content list */}
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const }}>
                Content
              </div>
              <Link href={`/clients/${id}/content/new`} style={{
                fontSize: '11px', color: '#555', textDecoration: 'none',
                padding: '4px 10px', border: '1px solid #2a2a2a', borderRadius: '4px',
              }}>
                + Generate
              </Link>
            </div>
            {contentItems && contentItems.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {contentItems.map(item => (
                  <Link key={item.id} href={`/clients/${id}/content/${item.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display: 'grid', gridTemplateColumns: '48px 1fr auto',
                      gap: '12px', alignItems: 'center', padding: '10px',
                      borderRadius: '8px', background: '#111', border: '1px solid #1a1a1a',
                    }}>
                      {item.image_url ? (
                        <img src={item.image_url} alt="" style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '4px' }} />
                      ) : (
                        <div style={{ width: '48px', height: '48px', background: '#1a1a1a', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: '9px', color: '#333', textTransform: 'capitalize' as const }}>{item.content_type}</span>
                        </div>
                      )}
                      <div>
                        <div style={{ fontSize: '11px', color: '#444', marginBottom: '3px', textTransform: 'capitalize' as const }}>
                          {item.platform} · {item.content_type}
                        </div>
                        <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', whiteSpace: 'nowrap' as const, textOverflow: 'ellipsis', maxWidth: '380px' }}>
                          {item.caption || 'No caption yet'}
                        </div>
                      </div>
                      <span style={{
                        fontSize: '10px', padding: '2px 8px', borderRadius: '3px', whiteSpace: 'nowrap' as const,
                        background: `${STATUS_COLORS[item.status] || '#555'}22`,
                        color: STATUS_COLORS[item.status] || '#555',
                        border: `1px solid ${STATUS_COLORS[item.status] || '#555'}44`,
                        textTransform: 'capitalize' as const,
                      }}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center' as const, padding: '40px 0' }}>
                <p style={{ color: '#333', fontSize: '13px', marginBottom: '16px' }}>No content yet.</p>
                <Link href={`/clients/${id}/content/new`} style={{
                  fontSize: '13px', color: '#888', textDecoration: 'none',
                  padding: '10px 20px', border: '1px solid #2a2a2a', borderRadius: '8px',
                }}>
                  Generate first piece
                </Link>
              </div>
            )}
          </div>

          {/* Brand summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '16px' }}>
                Brand
              </div>
              {brand ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {Array.isArray(brand.brand_voice) && brand.brand_voice.length > 0 && (
  <div>
    <div style={{ fontSize: '10px', color: '#444', marginBottom: '6px', textTransform: 'uppercase' as const, letterSpacing: '1px' }}>Voice</div>
    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' as const }}>
      {brand.brand_voice.map((adj: string) => (
        <span key={adj} style={{ fontSize: '11px', color: '#666', padding: '2px 8px', background: '#1a1a1a', borderRadius: '4px' }}>{adj}</span>
      ))}
    </div>
  </div>
)}
                  {brand.content_pillars?.length > 0 && (
                    <div>
                      <div style={{ fontSize: '10px', color: '#444', marginBottom: '6px', textTransform: 'uppercase' as const, letterSpacing: '1px' }}>Pillars</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        {brand.content_pillars.slice(0, 4).map((pillar: string) => (
                          <span key={pillar} style={{ fontSize: '12px', color: '#666' }}>· {pillar}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  <Link href={`/clients/${id}/brand`} style={{ fontSize: '12px', color: '#555', textDecoration: 'none', marginTop: '4px' }}>
                    Edit brand profile →
                  </Link>
                </div>
              ) : (
                <div>
                  <p style={{ fontSize: '12px', color: '#444', marginBottom: '12px' }}>No brand profile yet.</p>
                  <Link href={`/clients/${id}/brand`} style={{
                    fontSize: '12px', color: '#888', textDecoration: 'none',
                    padding: '8px 14px', border: '1px solid #2a2a2a', borderRadius: '6px',
                  }}>
                    Set up brand →
                  </Link>
                </div>
              )}
            </div>

            {/* Mini calendar */}
            {(() => {
              const PLATFORM_COLORS: Record<string, string> = {
                instagram: '#C4956A',
                tiktok: '#e87461',
                linkedin: '#8AA8D4',
              }
              const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
              const startDow = new Date(calYear, calMonth, 1).getDay() // 0=Sun
              // Convert to Mon-first (0=Mon … 6=Sun)
              const startOffset = (startDow + 6) % 7
              const totalCells = Math.ceil((daysInMonth + startOffset) / 7) * 7
              const monthLabel = firstOfMonth.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
              const totalItems = (calendarItems || []).length

              return (
                <Link href={`/clients/${id}/calendar`} style={{ textDecoration: 'none' }}>
                  <div style={{
                    ...card,
                    cursor: 'pointer',
                    transition: 'border-color 0.15s',
                  }}
                    onMouseEnter={undefined}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                      <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const }}>
                        Calendar
                      </div>
                      <span style={{ fontSize: '11px', color: '#555' }}>
                        {totalItems > 0 ? `${totalItems} pieces` : 'No calendar yet'}
                      </span>
                    </div>

                    <div style={{ fontSize: '12px', color: '#777', marginBottom: '10px' }}>{monthLabel}</div>

                    {/* Day headers */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '4px' }}>
                      {['M','T','W','T','F','S','S'].map((d, i) => (
                        <div key={i} style={{ fontSize: '9px', color: '#333', textAlign: 'center' as const, letterSpacing: '0.5px' }}>{d}</div>
                      ))}
                    </div>

                    {/* Day cells */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
                      {Array.from({ length: totalCells }).map((_, i) => {
                        const dayNum = i - startOffset + 1
                        const isValid = dayNum >= 1 && dayNum <= daysInMonth
                        const platforms = isValid ? (dayMap[dayNum] || []) : []
                        const hasContent = platforms.length > 0
                        const isToday = isValid && calYear === now.getFullYear() && calMonth === now.getMonth() && dayNum === now.getDate()
                        return (
                          <div key={i} style={{
                            height: '28px',
                            borderRadius: '4px',
                            background: hasContent ? '#1a1a1a' : 'transparent',
                            border: isToday ? '1px solid #444' : '1px solid transparent',
                            display: 'flex',
                            flexDirection: 'column' as const,
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '2px',
                            position: 'relative' as const,
                          }}>
                            {isValid && (
                              <>
                                <span style={{
                                  fontSize: '8px',
                                  color: hasContent ? '#999' : '#333',
                                  lineHeight: 1,
                                }}>
                                  {dayNum}
                                </span>
                                {hasContent && (
                                  <div style={{ display: 'flex', gap: '1px' }}>
                                    {[...new Set(platforms)].slice(0, 3).map((p, pi) => (
                                      <div key={pi} style={{
                                        width: '4px', height: '4px', borderRadius: '50%',
                                        background: PLATFORM_COLORS[p] || '#555',
                                      }} />
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>

                    <div style={{ marginTop: '12px', fontSize: '11px', color: '#444' }}>
                      View full calendar →
                    </div>
                  </div>
                </Link>
              )
            })()}

            {/* Client info */}
            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '16px' }}>
                Details
              </div>

              {/* Static info */}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <span style={{ fontSize: '11px', color: '#444' }}>Since</span>
                <span style={{ fontSize: '11px', color: '#666' }}>
                  {new Date(client.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
                </span>
              </div>

              {/* Editable email */}
              <form action={changeEmail} style={{ marginBottom: '16px' }}>
                <input type="hidden" name="client_id" value={id} />
                <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Email</div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="email"
                    name="email"
                    defaultValue={client.email || ''}
                    placeholder="client@example.com"
                    style={{
                      flex: 1, padding: '7px 10px', background: '#111',
                      border: '1px solid #2a2a2a', borderRadius: '6px',
                      color: '#f0ede6', fontSize: '12px', outline: 'none',
                      fontFamily: 'system-ui, sans-serif',
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      padding: '7px 12px', background: '#1a1a1a',
                      border: '1px solid #2a2a2a', borderRadius: '6px',
                      color: '#666', fontSize: '12px', cursor: 'pointer',
                      whiteSpace: 'nowrap' as const,
                    }}
                  >
                    Save
                  </button>
                </div>
              </form>

              {/* Invite button — can invite any email, pre-filled with stored one */}
              <InviteButton clientId={id} defaultEmail={client.email || ''} />

              {/* Tier selector */}
              <form action={changeTier} style={{ marginBottom: '10px' }}>
                <input type="hidden" name="client_id" value={id} />
                <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Plan</div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <select
                    name="tier"
                    defaultValue={client.tier || 'starter'}
                    style={{
                      flex: 1, padding: '7px 10px', background: '#111',
                      border: '1px solid #2a2a2a', borderRadius: '6px',
                      color: '#f0ede6', fontSize: '13px', outline: 'none',
                      fontFamily: 'system-ui, sans-serif',
                    }}
                  >
                    <option value="starter">Starter — €299/mo · 10 posts</option>
                    <option value="growth">Growth — €599/mo · 25 posts</option>
                    <option value="pro">Pro — €999/mo · 40 posts</option>
                  </select>
                  <button
                    type="submit"
                    style={{
                      padding: '7px 12px', background: '#1a2a1a',
                      border: '1px solid #3a5a3a', borderRadius: '6px',
                      color: '#8DB4A0', fontSize: '12px', cursor: 'pointer',
                      whiteSpace: 'nowrap' as const,
                    }}
                  >
                    Save
                  </button>
                </div>
              </form>

              {/* Platform selector */}
              <form action={changePlatforms} style={{ marginBottom: '10px' }}>
                <input type="hidden" name="client_id" value={id} />
                <input type="hidden" name="tier" value={client.tier || 'starter'} />
                <div style={{
                  fontSize: '10px', color: '#444', letterSpacing: '1px',
                  textTransform: 'uppercase' as const, marginBottom: '6px',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <span>Platforms</span>
                  <span style={{ fontSize: '9px', color: '#333' }}>
                    {TIER_CONFIG[resolvedTier].max_platforms === null
                      ? 'all included'
                      : `max ${TIER_CONFIG[resolvedTier].max_platforms}`}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '4px', marginBottom: '8px' }}>
                  {ALL_PLATFORMS.map(platform => {
                    const maxP = TIER_CONFIG[resolvedTier].max_platforms
                    const isChecked = clientPlatforms.includes(platform)
                    // Disable unchecked items if tier max already reached
                    const atLimit = maxP !== null && clientPlatforms.length >= maxP && !isChecked
                    return (
                      <label
                        key={platform}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '8px',
                          fontSize: '12px',
                          color: atLimit ? '#333' : isChecked ? '#888' : '#555',
                          cursor: atLimit ? 'not-allowed' : 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          name="platforms"
                          value={platform}
                          defaultChecked={isChecked}
                          disabled={atLimit}
                          style={{ accentColor: '#8DB4A0' }}
                        />
                        {PLATFORM_LABELS[platform]}
                      </label>
                    )
                  })}
                </div>
                <button
                  type="submit"
                  style={{
                    width: '100%', padding: '7px 12px', background: '#1a2a1a',
                    border: '1px solid #3a5a3a', borderRadius: '6px',
                    color: '#8DB4A0', fontSize: '12px', cursor: 'pointer',
                  }}
                >
                  Save platforms
                </button>
              </form>

              {/* Status selector */}
              <form action={changeStatus} style={{ marginBottom: '16px' }}>
                <input type="hidden" name="client_id" value={id} />
                <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Status</div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <select
                    name="status"
                    defaultValue={client.status || 'active'}
                    style={{
                      flex: 1, padding: '7px 10px', background: '#111',
                      border: '1px solid #2a2a2a', borderRadius: '6px',
                      color: '#f0ede6', fontSize: '13px', outline: 'none',
                      fontFamily: 'system-ui, sans-serif',
                    }}
                  >
                    <option value="active">Active</option>
                    <option value="onboarding">Onboarding</option>
                    <option value="paused">Paused</option>
                  </select>
                  <button
                    type="submit"
                    style={{
                      padding: '7px 12px', background: '#1a2a1a',
                      border: '1px solid #3a5a3a', borderRadius: '6px',
                      color: '#8DB4A0', fontSize: '12px', cursor: 'pointer',
                      whiteSpace: 'nowrap' as const,
                    }}
                  >
                    Save
                  </button>
                </div>
              </form>

              <form action={deleteClient}>
                <input type="hidden" name="client_id" value={id} />
                <button
                  type="submit"
                  style={{
                    width: '100%', padding: '8px', background: '#1a0a0a',
                    border: '1px solid #4a2a2a', borderRadius: '6px',
                    color: '#e87461', fontSize: '12px', cursor: 'pointer',
                  }}
                >
                  Delete client
                </button>
              </form>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}