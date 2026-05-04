import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import { PLATFORM_COLORS } from '@/lib/constants'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        // Service role key doesn't use session cookies — no-op for setAll
        setAll: () => {},
      },
    }
  )
}

async function approveItem(formData: FormData) {
  'use server'
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  const supabase = await getSupabase()
  await supabase.from('content_items')
    .update({ status: 'approved', updated_at: new Date().toISOString() })
    .eq('id', itemId)
  revalidatePath('/dashboard')
}

async function discardItem(formData: FormData) {
  'use server'
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  const supabase = await getSupabase()
  await supabase.from('content_items').delete().eq('id', itemId)
  revalidatePath('/dashboard')
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

export default async function DashboardPage() {
  const supabase = await getSupabase()

  const startOfMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  ).toISOString()

  const [
    { data: clients, error: clientsError },
    { data: reviewQueue },
    { count: totalPublished },
    { count: totalPending },
    { data: jobCosts },
    { data: monthlyItems },
  ] = await Promise.all([
    supabase.from('clients').select('id, name, tier, status, created_at').order('created_at', { ascending: false }),
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, pillar, caption, image_url, status, created_at, clients(name)')
      .eq('status', 'in_review')
      .order('created_at', { ascending: false })
      .limit(20),
    supabase.from('content_items').select('*', { count: 'exact', head: true }).eq('status', 'published'),
    supabase.from('content_items').select('*', { count: 'exact', head: true }).eq('status', 'in_review'),
    supabase.from('generation_jobs').select('job_type, cost_eur').gte('created_at', startOfMonth).limit(500),
    supabase.from('content_items')
      .select('client_id, status, created_at')
      .gte('created_at', startOfMonth)
      .in('status', ['approved', 'published']),
  ])

  // Cost tracker calculations
  let captionCost = 0
  let imageCost = 0
  for (const job of jobCosts || []) {
    const cost = Number(job.cost_eur) || 0
    if (job.job_type?.includes('image') || job.job_type?.includes('carousel_image')) {
      imageCost += cost
    } else {
      captionCost += cost
    }
  }
  const totalCost = captionCost + imageCost

  // Client health summary
  const clientHealthMap: Record<string, { count: number; lastDate: string | null }> = {}
  for (const item of monthlyItems || []) {
    if (!clientHealthMap[item.client_id]) {
      clientHealthMap[item.client_id] = { count: 0, lastDate: null }
    }
    clientHealthMap[item.client_id].count++
    const d = item.created_at
    if (!clientHealthMap[item.client_id].lastDate || d > clientHealthMap[item.client_id].lastDate!) {
      clientHealthMap[item.client_id].lastDate = d
    }
  }

  function healthDot(clientId: string): string {
    const h = clientHealthMap[clientId]
    if (!h || h.count === 0) return '#e87461' // red — nothing this month
    const lastMs = new Date(h.lastDate!).getTime()
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    if (lastMs >= weekAgo) return '#8DB4A0' // green — this week
    return '#C4956A' // amber — this month but not this week
  }

  const TIER_COLORS: Record<string, string> = {
    starter: '#8AA8D4',
    growth: '#C4956A',
    pro: '#8DB4A0',
  }

  const STATUS_COLORS: Record<string, string> = {
    active: '#8DB4A0',
    onboarding: '#C4956A',
    paused: '#555',
  }

  const PLATFORM_BADGES = PLATFORM_COLORS

  const card = {
    background: '#141414',
    border: '1px solid #1e1e1e',
    borderRadius: '12px',
    padding: '24px',
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Top nav */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '16px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span style={{ fontSize: '15px', fontWeight: '600' }}>Agency</span>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <Link href="/dashboard" style={{ fontSize: '13px', color: '#f0ede6', textDecoration: 'none' }}>Dashboard</Link>
          <Link href="/clients/new" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>+ New client</Link>
        </div>
      </div>

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
          {[
            { label: 'Active clients', value: clients?.filter(c => !c.status || c.status === 'active').length || 0, color: '#8DB4A0' },
            { label: 'Needs review', value: totalPending || 0, color: '#C4956A' },
            { label: 'Published total', value: totalPublished || 0, color: '#8AA8D4' },
            { label: 'MRR est.', value: `€${((clients || []).reduce((sum, c) => sum + (c.tier === 'pro' ? 999 : c.tier === 'growth' ? 599 : 299), 0)).toLocaleString()}`, color: '#8DB4A0' },
          ].map(stat => (
            <div key={stat.label} style={{ ...card, textAlign: 'center' as const }}>
              <div style={{ fontSize: '28px', fontWeight: '300', color: stat.color }}>{stat.value}</div>
              <div style={{ fontSize: '11px', color: '#555', marginTop: '4px', letterSpacing: '1px', textTransform: 'uppercase' }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Cost tracker */}
        <div style={{ ...card, marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '32px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' }}>
            This month&apos;s generation cost
          </div>
          <div style={{ display: 'flex', gap: '24px', fontSize: '13px' }}>
            <span style={{ color: '#888' }}>Captions: <span style={{ color: '#f0ede6' }}>€{captionCost.toFixed(3)}</span></span>
            <span style={{ color: '#444' }}>|</span>
            <span style={{ color: '#888' }}>Images: <span style={{ color: '#f0ede6' }}>€{imageCost.toFixed(3)}</span></span>
            <span style={{ color: '#444' }}>|</span>
            <span style={{ color: '#888' }}>Total: <span style={{ color: '#8DB4A0', fontWeight: '500' }}>€{totalCost.toFixed(3)}</span></span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>

          {/* Review queue */}
          <div style={card}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '20px' }}>
              Review queue {totalPending ? `(${totalPending})` : ''}
            </div>
            {reviewQueue && reviewQueue.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {reviewQueue.map((item: any) => (
                  <div key={item.id} style={{
                    display: 'grid', gridTemplateColumns: '40px 1fr 80px',
                    gap: '10px', alignItems: 'center', padding: '10px',
                    borderRadius: '8px', background: '#111', border: '1px solid #1a1a1a',
                  }}>
                    {/* Thumbnail */}
                    {item.image_url ? (
                      <img src={item.image_url} alt="" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                    ) : (
                      <div style={{ width: '40px', height: '40px', background: '#1a1a1a', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: '8px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
                      </div>
                    )}

                    {/* Info — links to review page */}
                    <Link href={`/clients/${item.client_id}/content/${item.id}`} style={{ textDecoration: 'none', overflow: 'hidden' }}>
                      <div style={{ fontSize: '11px', color: '#555', marginBottom: '2px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span style={{ textTransform: 'capitalize' }}>{(item.clients as any)?.name}</span>
                        <span style={{
                          padding: '1px 6px', borderRadius: '3px', fontSize: '10px',
                          background: `${PLATFORM_BADGES[item.platform] || '#555'}22`,
                          color: PLATFORM_BADGES[item.platform] || '#555',
                          border: `1px solid ${PLATFORM_BADGES[item.platform] || '#555'}44`,
                          textTransform: 'capitalize',
                        }}>
                          {item.platform}
                        </span>
                        <span style={{
                          padding: '1px 6px', borderRadius: '3px', fontSize: '10px',
                          background: '#1a1a1a', color: '#555', border: '1px solid #2a2a2a',
                          textTransform: 'capitalize',
                        }}>
                          {item.content_type}
                        </span>
                        <span style={{ color: '#333', fontSize: '10px' }}>{timeAgo(item.created_at)}</span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                        {item.caption || 'No caption yet'}
                      </div>
                    </Link>

                    {/* Actions: Approve / Review / Discard */}
                    <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
                      <form action={approveItem}>
                        <input type="hidden" name="item_id" value={item.id} />
                        <button type="submit" style={{ width: '100%', padding: '4px 10px', background: '#0a1a0a', border: '1px solid #2a4a2a', borderRadius: '5px', color: '#8DB4A0', fontSize: '11px', cursor: 'pointer', whiteSpace: 'nowrap' as const }}>
                          ✓ Approve
                        </button>
                      </form>
                      <Link href={`/clients/${item.client_id}/content/${item.id}`} style={{ display: 'block', textAlign: 'center' as const, padding: '4px 10px', background: '#0a0a1a', border: '1px solid #2a2a4a', borderRadius: '5px', color: '#8AA8D4', fontSize: '11px', textDecoration: 'none', whiteSpace: 'nowrap' as const }}>
                        ↗ Review
                      </Link>
                      <form action={discardItem}>
                        <input type="hidden" name="item_id" value={item.id} />
                        <button type="submit" style={{ width: '100%', padding: '4px 10px', background: '#1a0a0a', border: '1px solid #4a2a2a', borderRadius: '5px', color: '#e87461', fontSize: '11px', cursor: 'pointer', whiteSpace: 'nowrap' as const }}>
                          ✕ Discard
                        </button>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#333', fontSize: '13px' }}>Queue is clear — nothing to review.</p>
            )}
          </div>

          {/* Clients list */}
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' }}>
                Clients
              </div>
              <Link href="/clients/new" style={{ fontSize: '11px', color: '#555', textDecoration: 'none', padding: '4px 10px', border: '1px solid #2a2a2a', borderRadius: '4px' }}>
                + Add
              </Link>
            </div>
            {clients && clients.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {clients.map(client => (
                  <Link key={client.id} href={`/clients/${client.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '12px', borderRadius: '8px', background: '#111',
                      border: '1px solid #1a1a1a', cursor: 'pointer',
                    }}>
                      <div>
                        <div style={{ fontSize: '13px', color: '#f0ede6', marginBottom: '3px' }}>{client.name}</div>
                        <div style={{ fontSize: '11px', color: '#444' }}>
                          {new Date(client.created_at).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span style={{
                          fontSize: '10px', padding: '2px 8px', borderRadius: '3px',
                          background: `${TIER_COLORS[client.tier] || '#555'}22`,
                          color: TIER_COLORS[client.tier] || '#555',
                          border: `1px solid ${TIER_COLORS[client.tier] || '#555'}44`,
                          textTransform: 'capitalize',
                        }}>
                          {client.tier}
                        </span>
                        <span style={{
                          fontSize: '10px', padding: '2px 8px', borderRadius: '3px',
                          background: `${STATUS_COLORS[client.status] || '#555'}22`,
                          color: STATUS_COLORS[client.status] || '#555',
                          border: `1px solid ${STATUS_COLORS[client.status] || '#555'}44`,
                          textTransform: 'capitalize',
                        }}>
                          {client.status || 'active'}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center' as const, padding: '40px 0' }}>
                {clientsError ? (
                  <>
                    <p style={{ color: '#e87461', fontSize: '12px', marginBottom: '8px' }}>Failed to load clients</p>
                    <p style={{ color: '#444', fontSize: '11px', marginBottom: '16px', fontFamily: 'monospace' }}>{clientsError.message}</p>
                  </>
                ) : (
                  <p style={{ color: '#333', fontSize: '13px', marginBottom: '16px' }}>No clients yet.</p>
                )}
                <Link href="/clients/new" style={{
                  fontSize: '13px', color: '#888', textDecoration: 'none',
                  padding: '10px 20px', border: '1px solid #2a2a2a', borderRadius: '8px',
                }}>
                  Add your first client
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Client health summary */}
        {clients && clients.length > 0 && (
          <div style={card}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>
              Client health — this month
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '8px' }}>
              {clients.map(client => {
                const h = clientHealthMap[client.id]
                const dot = healthDot(client.id)
                const count = h?.count || 0
                const lastDate = h?.lastDate
                  ? new Date(h.lastDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                  : null
                return (
                  <Link key={client.id} href={`/clients/${client.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{ background: '#111', border: '1px solid #1a1a1a', borderRadius: '8px', padding: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: dot, flexShrink: 0 }} />
                      <div style={{ overflow: 'hidden', flex: 1 }}>
                        <div style={{ fontSize: '13px', color: '#888', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{client.name}</div>
                        <div style={{ fontSize: '11px', color: '#444', marginTop: '2px' }}>
                          {count} post{count !== 1 ? 's' : ''} this month
                          {lastDate ? ` · last ${lastDate}` : ''}
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
            <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '11px', color: '#444' }}>
              <span><span style={{ color: '#8DB4A0' }}>●</span> Posted this week</span>
              <span><span style={{ color: '#C4956A' }}>●</span> Posted this month</span>
              <span><span style={{ color: '#e87461' }}>●</span> Nothing this month</span>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
