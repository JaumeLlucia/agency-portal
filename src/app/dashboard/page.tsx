import { redirect } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@clerk/nextjs/server'
import { UserButton } from '@clerk/nextjs'
import { createServiceClient } from '@/lib/supabase-server'
import Wordmark from '@/app/_components/brand/Wordmark'
import DashboardKanban, { type KanbanColumns, type KanbanItem } from './DashboardKanban'
import { moveItem } from './actions'

function getSupabase() {
  return createServiceClient()
}

function toKanbanItems(rows: any[] | null, opts: { status?: string; href: (item: any) => string }): KanbanItem[] {
  return (rows || []).map((item: any) => ({
    id: item.id,
    client_id: item.client_id,
    client_name: (item.clients as any)?.name || 'Unknown',
    platform: item.platform,
    content_type: item.content_type,
    status: opts.status || item.status || 'draft',
    title: item.title ?? null,
    direction: item.direction ?? null,
    caption: item.caption ?? null,
    image_url: item.image_url ?? null,
    pillar: item.pillar ?? null,
    scheduled_at: item.scheduled_at ?? null,
    updated_at: item.updated_at ?? null,
    created_at: item.created_at ?? null,
    brief_revision_count: item.brief_revision_count ?? null,
    href: opts.href(item),
  }))
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

export default async function DashboardPage() {
  const supabase = getSupabase()

  // Block clients from accessing the operator dashboard
  const user = await currentUser()
  if (user) {
    const email = user.emailAddresses[0]?.emailAddress
    if (email) {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email)
        .single()
      if (client) redirect('/portal')
    }
  }

  const startOfMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  ).toISOString()

  // Items are considered "stuck" if still mid-generation after this long.
  const stuckCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString()

  const [
    { data: clients, error: clientsError },
    { data: briefQueue },
    { data: contentQueue },
    { data: clientReviewQueue },
    { count: totalPublished },
    { count: totalGenerating },
    { data: jobCosts },
    { data: monthlyItems },
    { data: attentionQueue },
    { data: generatingQueue },
    { data: approvedQueue },
    { data: discardedQueue },
  ] = await Promise.all([
    supabase.from('clients').select('id, name, email, tier, status, created_at, onboarding_status, payment_method').order('created_at', { ascending: false }),
    // Briefs awaiting review (status='draft')
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, pillar, title, direction, scheduled_at, brief_revision_count, created_at, clients(name)')
      .eq('status', 'draft')
      .order('scheduled_at', { ascending: true })
      .limit(30),
    // Generated content awaiting operator review (status='in_review')
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, pillar, caption, image_url, created_at, clients(name)')
      .eq('status', 'in_review')
      .order('created_at', { ascending: false })
      .limit(20),
    // Sent to client, awaiting their final approval (status='client_review')
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, caption, image_url, updated_at, clients(name)')
      .eq('status', 'client_review')
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase.from('content_items').select('*', { count: 'exact', head: true }).eq('status', 'published'),
    supabase.from('content_items').select('*', { count: 'exact', head: true }).in('status', ['pending_generation', 'generating', 'clips_ready', 'assembling']),
    supabase.from('generation_jobs').select('job_type, cost_eur').gte('created_at', startOfMonth).limit(500),
    supabase.from('content_items')
      .select('client_id, status, created_at')
      .gte('created_at', startOfMonth)
      .in('status', ['approved', 'published']),
    // Failed or stuck generations — operator-visible recovery queue (C5).
    // Shows failed items at any age, plus mid-generation items idle > 15 min.
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, status, title, updated_at, clients(name)')
      .in('status', ['failed', 'pending_generation', 'generating', 'clips_ready', 'assembling'])
      .or(`status.eq.failed,updated_at.lt.${stuckCutoff}`)
      .order('updated_at', { ascending: true })
      .limit(20),
    // Currently generating, not yet "stuck" (those surface in attentionQueue instead)
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, status, title, updated_at, created_at, clients(name)')
      .in('status', ['pending_generation', 'generating', 'clips_ready', 'assembling'])
      .gte('updated_at', stuckCutoff)
      .order('updated_at', { ascending: false })
      .limit(20),
    // Recently approved — scheduled for publishing
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, title, caption, image_url, scheduled_at, updated_at, clients(name)')
      .eq('status', 'approved')
      .order('updated_at', { ascending: false })
      .limit(15),
    // Recently discarded
    supabase.from('content_items')
      .select('id, client_id, platform, content_type, title, caption, image_url, updated_at, clients(name)')
      .eq('status', 'discarded')
      .order('updated_at', { ascending: false })
      .limit(10),
  ])

  const briefCount = briefQueue?.length ?? 0
  const contentCount = contentQueue?.length ?? 0

  const kanbanColumns: KanbanColumns = {
    attention: toKanbanItems(attentionQueue, {
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
    briefs: toKanbanItems(briefQueue, {
      status: 'draft',
      href: item => `/clients/${item.client_id}/calendar`,
    }),
    generating: toKanbanItems(generatingQueue, {
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
    in_review: toKanbanItems(contentQueue, {
      status: 'in_review',
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
    client_review: toKanbanItems(clientReviewQueue, {
      status: 'client_review',
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
    approved: toKanbanItems(approvedQueue, {
      status: 'approved',
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
    discarded: toKanbanItems(discardedQueue, {
      status: 'discarded',
      href: item => `/clients/${item.client_id}/content/${item.id}`,
    }),
  }

  // Cost tracker
  let captionCost = 0
  let imageCost = 0
  for (const job of jobCosts || []) {
    const cost = Number(job.cost_eur) || 0
    if (job.job_type?.includes('image') || job.job_type?.includes('carousel_image') || job.job_type === 'carousel') {
      imageCost += cost
    } else {
      captionCost += cost
    }
  }
  const totalCost = captionCost + imageCost

  // Client health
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
    if (!h || h.count === 0) return '#9b3b2f'
    const lastMs = new Date(h.lastDate!).getTime()
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    if (lastMs >= weekAgo) return '#2D4530'
    return '#5E4B3B'
  }

  const TIER_COLORS: Record<string, string> = { starter: '#6B7B84', growth: '#5E4B3B', pro: '#2D4530' }
  const STATUS_COLORS: Record<string, string> = { active: '#2D4530', onboarding: '#5E4B3B', paused: '#6B7B84' }

  const card = {
    background: '#fff',
    border: '1px solid var(--skapa-border)',
    borderRadius: '12px',
    padding: '24px',
  }
  const subCard: any = {
    padding: '10px',
    borderRadius: '8px',
    background: 'var(--skapa-bg)',
    border: '1px solid var(--skapa-linen)',
  }
  const sectionLabel: any = {
    fontSize: '11px',
    letterSpacing: '2px',
    color: '#6B7B84',
    textTransform: 'uppercase' as const,
    marginBottom: '20px',
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--skapa-bg)', color: 'var(--skapa-fg)', fontFamily: 'var(--font-body)' }}>

      {/* Top nav */}
      <div style={{
        borderBottom: '1px solid var(--skapa-border)', padding: '16px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <Wordmark size={22} />
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <Link href="/dashboard" style={{ fontSize: '13px', color: 'var(--skapa-fg)', textDecoration: 'none' }}>Dashboard</Link>
          <Link href="/clients/new" style={{ fontSize: '13px', color: '#6B7B84', textDecoration: 'none' }}>+ New client</Link>
          <UserButton />
        </div>
      </div>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', marginBottom: '24px' }}>
          {[
            { label: 'Active clients', value: clients?.filter(c => !c.status || c.status === 'active').length || 0, color: '#2D4530' },
            { label: 'Brief queue', value: briefCount, color: '#5E4B3B' },
            { label: 'Generating', value: totalGenerating || 0, color: '#6B7B84' },
            { label: 'Content queue', value: contentCount, color: '#5E4B3B' },
            { label: 'Published', value: totalPublished || 0, color: '#2D4530' },
          ].map(stat => (
            <div key={stat.label} style={{ ...card, textAlign: 'center' as const, padding: '16px' }}>
              <div style={{ fontSize: '24px', fontWeight: '300', color: stat.color }}>{stat.value}</div>
              <div style={{ fontSize: '10px', color: '#6B7B84', marginTop: '4px', letterSpacing: '1px', textTransform: 'uppercase' }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Cost tracker */}
        <div style={{ ...card, marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '32px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' }}>
            This month&apos;s generation cost
          </div>
          <div style={{ display: 'flex', gap: '24px', fontSize: '13px' }}>
            <span style={{ color: 'var(--skapa-bark)' }}>Captions: <span style={{ color: 'var(--skapa-fg)' }}>€{captionCost.toFixed(3)}</span></span>
            <span style={{ color: '#6B7B84' }}>|</span>
            <span style={{ color: 'var(--skapa-bark)' }}>Images: <span style={{ color: 'var(--skapa-fg)' }}>€{imageCost.toFixed(3)}</span></span>
            <span style={{ color: '#6B7B84' }}>|</span>
            <span style={{ color: 'var(--skapa-bark)' }}>Total: <span style={{ color: '#2D4530', fontWeight: '500' }}>€{totalCost.toFixed(3)}</span></span>
          </div>
        </div>

        {/* ──────────────────────────────────────────────────────────── */}
        {/* NEW CLIENTS — pending onboarding                             */}
        {/* ──────────────────────────────────────────────────────────── */}
        {(() => {
          const newClients = (clients || []).filter(c =>
            !c.onboarding_status || c.onboarding_status === 'pending' || c.onboarding_status === 'profile_submitted'
          )
          if (newClients.length === 0) return null
          return (
            <div style={{ ...card, marginBottom: '24px', borderColor: 'var(--skapa-border)' }}>
              <div style={sectionLabel}>
                New clients — onboarding needed ({newClients.length})
                <div style={{ fontSize: '10px', color: '#6B7B84', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
                  These clients signed up recently. Contact them to complete onboarding, then set up their brand profile.
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {newClients.map((c: any) => (
                  <div key={c.id} style={{ ...subCard, display: 'grid', gridTemplateColumns: '1fr auto', gap: '16px', alignItems: 'center' }}>
                    <div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '14px', color: 'var(--skapa-fg)' }}>{c.name}</span>
                        <span style={{
                          padding: '2px 8px', borderRadius: '4px', fontSize: '10px',
                          background: TIER_COLORS[c.tier] ? `${TIER_COLORS[c.tier]}22` : 'var(--skapa-linen)',
                          color: TIER_COLORS[c.tier] || '#6B7B84',
                          textTransform: 'capitalize',
                          border: `1px solid ${TIER_COLORS[c.tier] ? `${TIER_COLORS[c.tier]}44` : 'var(--skapa-border)'}`,
                        }}>
                          {c.tier}
                        </span>
                        {c.onboarding_status === 'profile_submitted' ? (
                          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: 'var(--skapa-linen)', color: '#6B7B84', border: '1px solid var(--skapa-border)' }}>
                            Brand draft submitted ✓
                          </span>
                        ) : (
                          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: 'var(--skapa-linen)', color: '#5E4B3B', border: '1px solid var(--skapa-border)' }}>
                            Awaiting onboarding
                          </span>
                        )}
                      </div>
                      {c.email && (
                        <div style={{ fontSize: '12px', color: '#6B7B84' }}>
                          <a href={`mailto:${c.email}`} style={{ color: '#6B7B84', textDecoration: 'none' }}>
                            {c.email}
                          </a>
                          <span style={{ color: '#6B7B84', marginLeft: '8px' }}>
                            Joined {timeAgo(c.created_at)}
                          </span>
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                      <Link href={`/clients/${c.id}/brand`} style={{
                        padding: '7px 14px', background: 'var(--skapa-linen)', border: '1px solid var(--skapa-border)',
                        borderRadius: '7px', color: '#2D4530', fontSize: '12px', textDecoration: 'none',
                      }}>
                        Brand profile →
                      </Link>
                      {c.email && (
                        <a href={`mailto:${c.email}?subject=Welcome to Skapa&body=Hi ${c.name},%0A%0AWelcome to Skapa! I'm your content manager and I'll be setting up your content plan shortly.%0A%0ABest`}
                          style={{
                            padding: '7px 14px', background: '#fff', border: '1px solid var(--skapa-border)',
                            borderRadius: '7px', color: '#6B7B84', fontSize: '12px', textDecoration: 'none',
                          }}>
                          Email →
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}

        {/* ──────────────────────────────────────────────────────────── */}
        {/* Review pipeline — Kanban board (drag or use buttons)         */}
        {/* ──────────────────────────────────────────────────────────── */}
        <DashboardKanban columns={kanbanColumns} moveItem={moveItem} />

        {/* Clients list + health */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' }}>
                Clients
              </div>
              <Link href="/clients/new" style={{ fontSize: '11px', color: '#6B7B84', textDecoration: 'none', padding: '4px 10px', border: '1px solid var(--skapa-border)', borderRadius: '4px' }}>
                + Add
              </Link>
            </div>
            {clients && clients.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {clients.map(client => (
                  <Link key={client.id} href={`/clients/${client.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '12px', borderRadius: '8px', background: 'var(--skapa-bg)',
                      border: '1px solid var(--skapa-linen)', cursor: 'pointer',
                    }}>
                      <div>
                        <div style={{ fontSize: '13px', color: 'var(--skapa-fg)', marginBottom: '3px' }}>{client.name}</div>
                        <div style={{ fontSize: '11px', color: '#6B7B84' }}>
                          {new Date(client.created_at).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '3px', background: `${TIER_COLORS[client.tier] || '#6B7B84'}22`, color: TIER_COLORS[client.tier] || '#6B7B84', border: `1px solid ${TIER_COLORS[client.tier] || '#6B7B84'}44`, textTransform: 'capitalize' }}>
                          {client.tier}
                        </span>
                        <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '3px', background: `${STATUS_COLORS[client.status] || '#6B7B84'}22`, color: STATUS_COLORS[client.status] || '#6B7B84', border: `1px solid ${STATUS_COLORS[client.status] || '#6B7B84'}44`, textTransform: 'capitalize' }}>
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
                    <p style={{ color: '#9b3b2f', fontSize: '12px', marginBottom: '8px' }}>Failed to load clients</p>
                    <p style={{ color: '#6B7B84', fontSize: '11px', marginBottom: '16px', fontFamily: 'monospace' }}>{clientsError.message}</p>
                  </>
                ) : (
                  <p style={{ color: '#6B7B84', fontSize: '13px', marginBottom: '16px' }}>No clients yet.</p>
                )}
                <Link href="/clients/new" style={{ fontSize: '13px', color: 'var(--skapa-bark)', textDecoration: 'none', padding: '10px 20px', border: '1px solid var(--skapa-border)', borderRadius: '8px' }}>
                  Add your first client
                </Link>
              </div>
            )}
          </div>

          {/* Client health summary */}
          {clients && clients.length > 0 && (
            <div style={card}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '16px' }}>
                Client health — this month
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {clients.map(client => {
                  const h = clientHealthMap[client.id]
                  const dot = healthDot(client.id)
                  const count = h?.count || 0
                  const lastDate = h?.lastDate
                    ? new Date(h.lastDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                    : null
                  return (
                    <Link key={client.id} href={`/clients/${client.id}`} style={{ textDecoration: 'none' }}>
                      <div style={{ background: 'var(--skapa-bg)', border: '1px solid var(--skapa-linen)', borderRadius: '8px', padding: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: dot, flexShrink: 0 }} />
                        <div style={{ overflow: 'hidden', flex: 1 }}>
                          <div style={{ fontSize: '13px', color: 'var(--skapa-bark)' }}>{client.name}</div>
                          <div style={{ fontSize: '11px', color: '#6B7B84', marginTop: '2px' }}>
                            {count} post{count !== 1 ? 's' : ''} this month
                            {lastDate ? ` · last ${lastDate}` : ''}
                          </div>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
