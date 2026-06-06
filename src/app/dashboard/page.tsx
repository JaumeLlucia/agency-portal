import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { currentUser } from '@clerk/nextjs/server'
import { PLATFORM_COLORS } from '@/lib/constants'
import { createServiceClient } from '@/lib/supabase-server'
import Wordmark from '@/app/_components/brand/Wordmark'

function getSupabase() {
  return createServiceClient()
}

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
}

/**
 * Verifies the current Clerk session belongs to an operator (not a client).
 * Server Actions call item endpoints with the webhook secret, so without this
 * guard a client session could bypass normal auth on those routes.
 */
async function assertOperator(): Promise<boolean> {
  const user = await currentUser()
  if (!user) return false
  const email = user.emailAddresses[0]?.emailAddress
  if (!email) return false
  const supabase = createServiceClient()
  const { data: clientRow } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .maybeSingle()
  // If the user exists in clients table they are a client, not an operator.
  return !clientRow
}

async function callItemEndpoint(itemId: string, suffix: string, body: Record<string, any> = {}) {
  await fetch(`${appUrl()}/api/content/items/${itemId}/${suffix}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
    },
    body: JSON.stringify(body),
  })
}

async function approveBrief(formData: FormData) {
  'use server'
  if (!await assertOperator()) return
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  await callItemEndpoint(itemId, 'approve-brief')
  revalidatePath('/dashboard')
}

async function discardItem(formData: FormData) {
  'use server'
  if (!await assertOperator()) return
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  await callItemEndpoint(itemId, 'discard')
  revalidatePath('/dashboard')
}

async function forwardToClient(formData: FormData) {
  'use server'
  if (!await assertOperator()) return
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  await callItemEndpoint(itemId, 'forward-to-client')
  revalidatePath('/dashboard')
}

async function finalizeItem(formData: FormData) {
  'use server'
  if (!await assertOperator()) return
  const itemId = formData.get('item_id') as string
  if (!itemId) return
  await callItemEndpoint(itemId, 'finalize')
  revalidatePath('/dashboard')
}

async function reviseBrief(formData: FormData) {
  'use server'
  if (!await assertOperator()) return
  const itemId = formData.get('item_id') as string
  const notes = formData.get('notes') as string
  if (!itemId || !notes?.trim()) return
  await callItemEndpoint(itemId, 'revise-brief', { notes })
  revalidatePath('/dashboard')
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
  ])

  const briefCount = briefQueue?.length ?? 0
  const contentCount = contentQueue?.length ?? 0
  const clientReviewCount = clientReviewQueue?.length ?? 0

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
  const STATUS_COLORS: Record<string, string> = { active: '#2D4530', onboarding: '#5E4B3B', paused: 'var(--skapa-slate)' }
  const PLATFORM_BADGES = PLATFORM_COLORS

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
    color: 'var(--skapa-slate)',
    textTransform: 'uppercase' as const,
    marginBottom: '20px',
  }
  const queueBtn = (color: string) => ({
    width: '100%',
    padding: '4px 10px',
    background: color === 'green' ? 'var(--skapa-linen)' : color === 'blue' ? 'var(--skapa-linen)' : color === 'amber' ? 'var(--skapa-linen)' : 'var(--skapa-linen)',
    border: `1px solid ${color === 'green' ? 'var(--skapa-border)' : color === 'blue' ? 'var(--skapa-border)' : color === 'amber' ? 'var(--skapa-border)' : '#9b3b2f'}`,
    borderRadius: '5px',
    color: color === 'green' ? '#2D4530' : color === 'blue' ? '#6B7B84' : color === 'amber' ? '#5E4B3B' : '#9b3b2f',
    fontSize: '11px',
    cursor: 'pointer',
    whiteSpace: 'nowrap' as const,
  })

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
          <Link href="/clients/new" style={{ fontSize: '13px', color: 'var(--skapa-slate)', textDecoration: 'none' }}>+ New client</Link>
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
              <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: '1px', textTransform: 'uppercase' }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Cost tracker */}
        <div style={{ ...card, marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '32px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: 'var(--skapa-slate)', textTransform: 'uppercase' }}>
            This month&apos;s generation cost
          </div>
          <div style={{ display: 'flex', gap: '24px', fontSize: '13px' }}>
            <span style={{ color: 'var(--skapa-bark)' }}>Captions: <span style={{ color: 'var(--skapa-fg)' }}>€{captionCost.toFixed(3)}</span></span>
            <span style={{ color: 'var(--skapa-slate)' }}>|</span>
            <span style={{ color: 'var(--skapa-bark)' }}>Images: <span style={{ color: 'var(--skapa-fg)' }}>€{imageCost.toFixed(3)}</span></span>
            <span style={{ color: 'var(--skapa-slate)' }}>|</span>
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
                <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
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
                          color: TIER_COLORS[c.tier] || 'var(--skapa-slate)',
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
                        <div style={{ fontSize: '12px', color: 'var(--skapa-slate)' }}>
                          <a href={`mailto:${c.email}`} style={{ color: 'var(--skapa-slate)', textDecoration: 'none' }}>
                            {c.email}
                          </a>
                          <span style={{ color: 'var(--skapa-slate)', marginLeft: '8px' }}>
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
                            borderRadius: '7px', color: 'var(--skapa-slate)', fontSize: '12px', textDecoration: 'none',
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
        {/* QUEUE 0 — Failed / stuck generations (recovery)              */}
        {/* ──────────────────────────────────────────────────────────── */}
        {attentionQueue && attentionQueue.length > 0 && (
          <div style={{ ...card, marginBottom: '24px', borderColor: '#9b3b2f' }}>
            <div style={sectionLabel}>
              ⚠ Needs attention — failed or stuck ({attentionQueue.length})
              <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
                Generation failed, or has been mid-flight over 15 minutes. Retry re-fires generation; Discard frees the slot.
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {attentionQueue.map((item: any) => (
                <div key={item.id} style={{ ...subCard, display: 'grid', gridTemplateColumns: '1fr 220px', gap: '12px', alignItems: 'center' }}>
                  <Link href={`/clients/${item.client_id}/content/${item.id}`} style={{ textDecoration: 'none', overflow: 'hidden' }}>
                    <div style={{ fontSize: '11px', color: 'var(--skapa-slate)', marginBottom: '2px', display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ textTransform: 'capitalize' }}>{(item.clients as any)?.name}</span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: `${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}22`, color: PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)', border: `1px solid ${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}44`, textTransform: 'capitalize' }}>
                        {item.platform}
                      </span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: 'var(--skapa-linen)', color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>
                        {item.content_type}
                      </span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: 'var(--skapa-linen)', color: '#9b3b2f', border: '1px solid #9b3b2f' }}>
                        {item.status === 'failed' ? 'failed' : `stuck · ${item.status}`}
                      </span>
                      <span style={{ color: 'var(--skapa-slate)', fontSize: '10px' }}>{timeAgo(item.updated_at)}</span>
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--skapa-fg)' }}>{item.title || '(untitled)'}</div>
                  </Link>
                  <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
                    <form action={approveBrief}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('green')}>↻ Retry generation</button>
                    </form>
                    <form action={discardItem}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('red')}>✕ Discard</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ──────────────────────────────────────────────────────────── */}
        {/* QUEUE 1 — Briefs awaiting review                             */}
        {/* ──────────────────────────────────────────────────────────── */}
        <div style={{ ...card, marginBottom: '24px' }}>
          <div style={sectionLabel}>
            ① Briefs awaiting your review {briefCount ? `(${briefCount})` : ''}
            <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
              Approve to immediately trigger generation. Revise to auto-rewrite the brief from your notes. Discard to kill the slot.
            </div>
          </div>

          {briefQueue && briefQueue.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {briefQueue.slice(0, 12).map((item: any) => (
                <div key={item.id} style={{ ...subCard, display: 'grid', gridTemplateColumns: '1fr 220px', gap: '12px', alignItems: 'start' }}>
                  <Link href={`/clients/${item.client_id}/calendar`} style={{ textDecoration: 'none', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '4px', fontSize: '11px', color: 'var(--skapa-slate)' }}>
                      <span style={{ textTransform: 'capitalize' }}>{(item.clients as any)?.name}</span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: `${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}22`, color: PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)', border: `1px solid ${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}44`, textTransform: 'capitalize' }}>
                        {item.platform}
                      </span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: 'var(--skapa-linen)', color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>
                        {item.content_type}
                      </span>
                      {item.brief_revision_count > 0 && (
                        <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: 'var(--skapa-linen)', color: '#5E4B3B', border: '1px solid var(--skapa-border)' }}>
                          revised ×{item.brief_revision_count}
                        </span>
                      )}
                      {item.scheduled_at && (
                        <span style={{ color: 'var(--skapa-slate)', fontSize: '10px' }}>
                          {new Date(item.scheduled_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--skapa-fg)', marginBottom: '4px' }}>
                      {item.title || '(untitled brief)'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--skapa-bark)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                      {item.direction || 'No direction yet'}
                    </div>
                  </Link>

                  <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
                    <form action={approveBrief}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('green')}>✓ Approve & generate</button>
                    </form>
                    <details>
                      <summary style={{ ...queueBtn('amber'), listStyle: 'none', textAlign: 'center' }}>💬 Revise</summary>
                      <form action={reviseBrief} style={{ marginTop: '4px', display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
                        <input type="hidden" name="item_id" value={item.id} />
                        <textarea name="notes" required minLength={3} placeholder="What should change?" rows={3} style={{ background: 'var(--skapa-bg)', color: 'var(--skapa-fg)', border: '1px solid var(--skapa-border)', borderRadius: '4px', padding: '6px', fontSize: '11px', resize: 'vertical' }} />
                        <button type="submit" style={queueBtn('amber')}>Rewrite brief</button>
                      </form>
                    </details>
                    <form action={discardItem}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('red')}>✕ Discard</button>
                    </form>
                  </div>
                </div>
              ))}
              {briefCount > 12 && (
                <div style={{ fontSize: '11px', color: 'var(--skapa-slate)', marginTop: '4px' }}>
                  + {briefCount - 12} more — view all in each client's calendar.
                </div>
              )}
            </div>
          ) : (
            <p style={{ color: 'var(--skapa-slate)', fontSize: '13px' }}>No briefs in the queue.</p>
          )}
        </div>

        {/* ──────────────────────────────────────────────────────────── */}
        {/* QUEUE 2 — Generated content                                   */}
        {/* ──────────────────────────────────────────────────────────── */}
        <div style={{ ...card, marginBottom: '24px' }}>
          <div style={sectionLabel}>
            ② Generated content for your review {contentCount ? `(${contentCount})` : ''}
            <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
              Approve directly to schedule, or send to client for final sign-off before publishing.
            </div>
          </div>
          {contentQueue && contentQueue.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {contentQueue.map((item: any) => (
                <div key={item.id} style={{
                  ...subCard,
                  display: 'grid', gridTemplateColumns: '40px 1fr 220px',
                  gap: '10px', alignItems: 'center',
                }}>
                  {item.image_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={item.image_url} alt="" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                  ) : (
                    <div style={{ width: '40px', height: '40px', background: 'var(--skapa-linen)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: '8px', color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{item.content_type}</span>
                    </div>
                  )}
                  <Link href={`/clients/${item.client_id}/content/${item.id}`} style={{ textDecoration: 'none', overflow: 'hidden' }}>
                    <div style={{ fontSize: '11px', color: 'var(--skapa-slate)', marginBottom: '2px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span style={{ textTransform: 'capitalize' }}>{(item.clients as any)?.name}</span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: `${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}22`, color: PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)', border: `1px solid ${PLATFORM_BADGES[item.platform] || 'var(--skapa-slate)'}44`, textTransform: 'capitalize' }}>
                        {item.platform}
                      </span>
                      <span style={{ padding: '1px 6px', borderRadius: '3px', fontSize: '10px', background: 'var(--skapa-linen)', color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>
                        {item.content_type}
                      </span>
                      <span style={{ color: 'var(--skapa-slate)', fontSize: '10px' }}>{timeAgo(item.created_at)}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--skapa-bark)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                      {item.caption || 'No caption yet'}
                    </div>
                  </Link>
                  <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '4px' }}>
                    <form action={finalizeItem}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('green')}>✓ Approve & schedule</button>
                    </form>
                    <form action={forwardToClient}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('blue')}>→ Send to client</button>
                    </form>
                    <Link href={`/clients/${item.client_id}/content/${item.id}`} style={{ ...queueBtn('amber'), textDecoration: 'none', textAlign: 'center' as const, display: 'block' }}>
                      💬 Open & revise
                    </Link>
                    <form action={discardItem}>
                      <input type="hidden" name="item_id" value={item.id} />
                      <button type="submit" style={queueBtn('red')}>✕ Discard</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--skapa-slate)', fontSize: '13px' }}>No generated content waiting on you.</p>
          )}
        </div>

        {/* ──────────────────────────────────────────────────────────── */}
        {/* QUEUE 3 — Awaiting client final                              */}
        {/* ──────────────────────────────────────────────────────────── */}
        <div style={{ ...card, marginBottom: '24px' }}>
          <div style={sectionLabel}>
            ③ Awaiting client final approval {clientReviewCount ? `(${clientReviewCount})` : ''}
            <div style={{ fontSize: '10px', color: 'var(--skapa-slate)', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' as const }}>
              Read-only — the client decides next. Once they approve, items go straight to the publishing queue.
            </div>
          </div>
          {clientReviewQueue && clientReviewQueue.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {clientReviewQueue.map((item: any) => (
                <Link key={item.id} href={`/clients/${item.client_id}/content/${item.id}`} style={{ textDecoration: 'none' }}>
                  <div style={{ ...subCard, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={item.image_url} alt="" style={{ width: '32px', height: '32px', objectFit: 'cover', borderRadius: '4px' }} />
                    ) : (
                      <div style={{ width: '32px', height: '32px', background: 'var(--skapa-linen)', borderRadius: '4px' }} />
                    )}
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{ fontSize: '11px', color: 'var(--skapa-slate)' }}>
                        {(item.clients as any)?.name} · {item.platform} · {item.content_type} · forwarded {timeAgo(item.updated_at)}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--skapa-bark)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                        {item.caption || '—'}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--skapa-slate)', fontSize: '13px' }}>Nothing currently with the client.</p>
          )}
        </div>

        {/* Clients list + health */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: 'var(--skapa-slate)', textTransform: 'uppercase' }}>
                Clients
              </div>
              <Link href="/clients/new" style={{ fontSize: '11px', color: 'var(--skapa-slate)', textDecoration: 'none', padding: '4px 10px', border: '1px solid var(--skapa-border)', borderRadius: '4px' }}>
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
                        <div style={{ fontSize: '11px', color: 'var(--skapa-slate)' }}>
                          {new Date(client.created_at).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '3px', background: `${TIER_COLORS[client.tier] || 'var(--skapa-slate)'}22`, color: TIER_COLORS[client.tier] || 'var(--skapa-slate)', border: `1px solid ${TIER_COLORS[client.tier] || 'var(--skapa-slate)'}44`, textTransform: 'capitalize' }}>
                          {client.tier}
                        </span>
                        <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '3px', background: `${STATUS_COLORS[client.status] || 'var(--skapa-slate)'}22`, color: STATUS_COLORS[client.status] || 'var(--skapa-slate)', border: `1px solid ${STATUS_COLORS[client.status] || 'var(--skapa-slate)'}44`, textTransform: 'capitalize' }}>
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
                    <p style={{ color: 'var(--skapa-slate)', fontSize: '11px', marginBottom: '16px', fontFamily: 'monospace' }}>{clientsError.message}</p>
                  </>
                ) : (
                  <p style={{ color: 'var(--skapa-slate)', fontSize: '13px', marginBottom: '16px' }}>No clients yet.</p>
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
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: 'var(--skapa-slate)', textTransform: 'uppercase', marginBottom: '16px' }}>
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
                          <div style={{ fontSize: '11px', color: 'var(--skapa-slate)', marginTop: '2px' }}>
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
