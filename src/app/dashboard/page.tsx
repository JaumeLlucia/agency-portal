import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Link from 'next/link'

export default async function DashboardPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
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

  const { data: clients } = await supabase
    .from('clients')
    .select('id, name, tier, status, created_at')
    .order('created_at', { ascending: false })

  const { data: reviewQueue } = await supabase
    .from('content_items')
    .select('id, client_id, platform, content_type, caption, image_url, status, created_at, clients(name)')
    .eq('status', 'in_review')
    .order('created_at', { ascending: false })
    .limit(20)

  const { count: totalPublished } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'published')

  const { count: totalPending } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'in_review')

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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '40px' }}>
          {[
            { label: 'Active clients', value: clients?.filter(c => c.status === 'active').length || 0, color: '#8DB4A0' },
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>

          {/* Review queue */}
          <div style={card}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '20px' }}>
              Review queue {totalPending ? `(${totalPending})` : ''}
            </div>
            {reviewQueue && reviewQueue.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {reviewQueue.map((item: any) => (
                  <Link key={item.id} href={`/clients/${item.client_id}/content/${item.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display: 'grid', gridTemplateColumns: '48px 1fr', gap: '12px',
                      alignItems: 'center', padding: '10px', borderRadius: '8px',
                      background: '#111', border: '1px solid #1a1a1a',
                      cursor: 'pointer',
                    }}>
                      {item.image_url ? (
                        <img src={item.image_url} alt="" style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '4px' }} />
                      ) : (
                        <div style={{ width: '48px', height: '48px', background: '#1a1a1a', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: '9px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
                        </div>
                      )}
                      <div style={{ overflow: 'hidden' }}>
                        <div style={{ fontSize: '11px', color: '#555', marginBottom: '3px', textTransform: 'capitalize' }}>
                          {(item.clients as any)?.name} · {item.platform}
                        </div>
                        <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                          {item.caption || 'No caption yet'}
                        </div>
                      </div>
                    </div>
                  </Link>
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
                <p style={{ color: '#333', fontSize: '13px', marginBottom: '16px' }}>No clients yet.</p>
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
      </div>
    </div>
  )
}