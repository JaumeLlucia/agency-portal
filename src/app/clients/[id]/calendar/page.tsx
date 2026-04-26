'use client'

import { useState, useEffect, useCallback } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import Link from 'next/link'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#C4956A',
  tiktok:    '#8AA8D4',
  linkedin:  '#8DB4A0',
  facebook:  '#7B9CC2',
}

const STATUS_COLORS: Record<string, string> = {
  draft:              '#444',
  pending_generation: '#6B8A7A',
  in_review:          '#C4956A',
  client_review:      '#8AA8D4',
  approved:           '#8DB4A0',
  revision_requested: '#e87461',
  published:          '#8DB4A0',
  failed:             '#e87461',
}

const CONTENT_TYPE_ICONS: Record<string, string> = {
  post:     '▪',
  carousel: '⊞',
  reel:     '▶',
  story:    '◎',
  video:    '▶',
  article:  '≡',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

function getMonthKey(year: number, month: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

export default function ClientCalendarPage({ params }: { params: { id: string } }) {
  const clientId = params.id

  const [client, setClient] = useState<{ id: string; name: string; tier: string } | null>(null)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [items, setItems] = useState<any[]>([])
  const [calendar, setCalendar] = useState<any | null>(null)
  const [loaded, setLoaded] = useState(false)

  // Monthly brief state
  const [monthlyBrief, setMonthlyBrief] = useState('')
  const [briefSaving, setBriefSaving] = useState(false)
  const [briefSaved, setBriefSaved] = useState(false)

  // Discard feedback state: maps item.id → feedback text
  const [discardFeedback, setDiscardFeedback] = useState<Record<string, string>>({})
  const [discardOpen, setDiscardOpen] = useState<string | null>(null)

  // Activation state
  const [activating, setActivating] = useState(false)
  const [activateError, setActivateError] = useState<string | null>(null)

  // Rejection state
  const [rejecting, setRejecting] = useState(false)
  const [rejectFeedback, setRejectFeedback] = useState('')
  const [showRejectForm, setShowRejectForm] = useState(false)

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()
  const monthKey = getMonthKey(year, month)

  const loadData = useCallback(async () => {
    setLoaded(false)

    const [clientRes, itemsRes, calRes] = await Promise.all([
      supabase.from('clients').select('id, name, tier').eq('id', clientId).single(),
      supabase.from('content_items')
        .select('id, platform, content_type, status, caption, scheduled_at, pillar, title, direction, rationale')
        .eq('client_id', clientId)
        .gte('scheduled_at', new Date(year, month, 1).toISOString())
        .lte('scheduled_at', new Date(year, month + 1, 0, 23, 59, 59).toISOString())
        .order('scheduled_at', { ascending: true }),
      supabase.from('content_calendars')
        .select('id, status, item_count, themes, campaign_direction, monthly_brief, approved_at, generation_triggered_at')
        .eq('client_id', clientId)
        .eq('month', monthKey)
        .maybeSingle(),
    ])

    setClient(clientRes.data)
    setItems(itemsRes.data || [])
    setCalendar(calRes.data)
    setMonthlyBrief(calRes.data?.monthly_brief || '')
    setLoaded(true)
  }, [clientId, year, month, monthKey])

  useEffect(() => { loadData() }, [loadData])

  async function saveMonthlyBrief() {
    if (!monthlyBrief.trim()) return
    setBriefSaving(true)
    try {
      await fetch('/api/portal/campaign-direction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: monthKey, monthly_brief: monthlyBrief, direction: monthlyBrief }),
      })
      setBriefSaved(true)
      setTimeout(() => setBriefSaved(false), 2500)
      loadData()
    } finally {
      setBriefSaving(false)
    }
  }

  async function discardItem(itemId: string) {
    const feedback = discardFeedback[itemId] || ''
    await fetch(`/api/content/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'rejected', revision_notes: feedback || 'Discarded from calendar review' }),
    })
    setItems(prev => prev.filter(i => i.id !== itemId))
    setDiscardOpen(null)
  }

  async function activateCalendar() {
    if (!calendar?.id) return
    setActivating(true)
    setActivateError(null)
    try {
      const res = await fetch(`/api/calendars/${calendar.id}/activate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.NEXT_PUBLIC_WEBHOOK_SECRET || '',
        },
      })
      const data = await res.json()
      if (!res.ok) {
        setActivateError(data.error || 'Activation failed')
        return
      }
      await loadData()
    } finally {
      setActivating(false)
    }
  }

  async function rejectCalendar() {
    if (!calendar?.id || !rejectFeedback.trim()) return
    setRejecting(true)
    try {
      const res = await fetch(`/api/calendars/${calendar.id}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.NEXT_PUBLIC_WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({ feedback: rejectFeedback }),
      })
      if (res.ok) {
        setShowRejectForm(false)
        setRejectFeedback('')
        await loadData()
      }
    } finally {
      setRejecting(false)
    }
  }

  // Calendar grid
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const daysInMonth = lastDay.getDate()
  const startDow = firstDay.getDay()
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - startDow + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

  const itemsByDay: Record<number, any[]> = {}
  items.forEach(item => {
    if (!item.scheduled_at) return
    const day = new Date(item.scheduled_at).getDate()
    if (!itemsByDay[day]) itemsByDay[day] = []
    itemsByDay[day].push(item)
  })

  const today = new Date()
  const draftItems = items.filter(i => i.status === 'draft')
  const calendarApproved = calendar?.status === 'approved'
  const generationTriggered = !!calendar?.generation_triggered_at

  const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const prevDate = new Date(year, month - 1, 1)
  const nextDate = new Date(year, month + 1, 1)

  const section: React.CSSProperties = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '20px 24px', marginBottom: '16px',
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '14px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <Link href="/dashboard" style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← Dashboard</Link>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <Link href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>{client?.name || '…'}</Link>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '13px', color: '#666' }}>Calendar</span>
        </div>
        <Link href={`/clients/${clientId}/content/new`} style={{
          padding: '7px 14px', border: '1px solid #2a2a2a', borderRadius: '8px',
          color: '#666', fontSize: '12px', textDecoration: 'none',
        }}>
          + Add post
        </Link>
      </div>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>

        {/* Month navigation + stats */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={() => setCurrentDate(prevDate)}
              style={{ background: 'none', border: 'none', color: '#555', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}
            >‹</button>
            <h1 style={{ fontSize: '20px', fontWeight: '400', margin: 0 }}>{monthName}</h1>
            <button
              onClick={() => setCurrentDate(nextDate)}
              style={{ background: 'none', border: 'none', color: '#555', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}
            >›</button>
            {/* Calendar status badge */}
            {calendar && (
              <span style={{
                fontSize: '11px', padding: '3px 10px', borderRadius: '5px', letterSpacing: '0.5px',
                background: generationTriggered ? '#1a2e20' : calendarApproved ? '#1a2a1a' : '#1a1a12',
                color: generationTriggered ? '#8DB4A0' : calendarApproved ? '#8DB4A0' : '#C4956A',
                border: `1px solid ${generationTriggered ? '#8DB4A044' : calendarApproved ? '#8DB4A033' : '#C4956A33'}`,
              }}>
                {generationTriggered ? 'Generating…' : calendarApproved ? 'Approved' : 'Draft — awaiting review'}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '20px' }}>
            {[
              { label: 'Total', count: items.length, color: '#555' },
              { label: 'Draft', count: draftItems.length, color: '#C4956A' },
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

        {/* Monthly themes (if calendar has been generated) */}
        {calendar?.themes?.length > 0 && (
          <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#333', letterSpacing: '1px' }}>THEMES:</span>
            {calendar.themes.map((t: string) => (
              <span key={t} style={{
                fontSize: '11px', padding: '3px 10px', borderRadius: '20px',
                background: '#1a1a1a', border: '1px solid #2a2a2a', color: '#666',
              }}>{t}</span>
            ))}
          </div>
        )}

        {/* Monthly strategy brief section */}
        <div style={section}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '6px' }}>
            Monthly strategy brief
          </div>
          <p style={{ fontSize: '12px', color: '#444', margin: '0 0 12px', lineHeight: '1.6' }}>
            Notes on campaigns, seasonal focus, or special priorities for this month.
            Included in calendar generation. Visible to both operator and client.
          </p>
          {calendar?.campaign_direction && (
            <div style={{ marginBottom: '10px', padding: '10px 14px', background: '#111', borderRadius: '8px', border: '1px solid #1e1e1e' }}>
              <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', marginBottom: '4px' }}>CLIENT BRIEF</div>
              <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.6' }}>{calendar.campaign_direction}</div>
            </div>
          )}
          <textarea
            value={monthlyBrief}
            onChange={e => setMonthlyBrief(e.target.value)}
            placeholder="e.g. Summer launch month — emphasise outdoor dining, terrace reopening event on the 15th. Push the new tasting menu."
            style={{
              width: '100%', minHeight: '80px', background: '#111',
              border: '1px solid #2a2a2a', borderRadius: '8px',
              color: '#e0ddd8', fontSize: '13px', padding: '10px 12px',
              resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
            <button
              onClick={saveMonthlyBrief}
              disabled={briefSaving || !monthlyBrief.trim() || monthlyBrief === (calendar?.monthly_brief || '')}
              style={{
                padding: '7px 18px',
                background: briefSaved ? '#1a2e20' : '#1a1a1a',
                border: `1px solid ${briefSaved ? '#8DB4A044' : '#2a2a2a'}`,
                borderRadius: '8px', color: briefSaved ? '#8DB4A0' : '#888',
                fontSize: '12px', cursor: 'pointer',
                opacity: briefSaving || !monthlyBrief.trim() || monthlyBrief === (calendar?.monthly_brief || '') ? 0.5 : 1,
              }}
            >
              {briefSaving ? 'Saving…' : briefSaved ? 'Saved ✓' : 'Save brief'}
            </button>
          </div>
        </div>

        {/* Calendar grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px', marginBottom: '3px' }}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
            <div key={d} style={{ fontSize: '11px', color: '#333', textAlign: 'center', padding: '8px 0', letterSpacing: '1px' }}>{d}</div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px', marginBottom: '24px' }}>
          {cells.map((day, i) => {
            const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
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
                      fontSize: '12px', color: isToday ? '#f0ede6' : '#333',
                      fontWeight: isToday ? '600' : '400', marginBottom: '5px',
                      width: '20px', height: '20px', borderRadius: '50%',
                      background: isToday ? '#2a2a2a' : 'transparent',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {day}
                    </div>

                    {dayItems.map((item: any) => (
                      <Link
                        key={item.id}
                        href={`/clients/${clientId}/content/${item.id}`}
                        style={{
                          display: 'block', marginBottom: '3px',
                          padding: '3px 5px', borderRadius: '4px',
                          background: `${PLATFORM_COLORS[item.platform] || '#555'}${item.status === 'draft' ? '10' : '15'}`,
                          borderLeft: `2px solid ${PLATFORM_COLORS[item.platform] || '#555'}${item.status === 'draft' ? '55' : ''}`,
                          textDecoration: 'none',
                          opacity: item.status === 'draft' ? 0.65 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '10px', color: PLATFORM_COLORS[item.platform] || '#555', textTransform: 'capitalize' }}>
                            {CONTENT_TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                          </span>
                          {item.status !== 'draft' && (
                            <span style={{
                              width: '5px', height: '5px', borderRadius: '50%',
                              background: STATUS_COLORS[item.status] || '#555',
                              display: 'inline-block', flexShrink: 0,
                            }} />
                          )}
                        </div>
                        {(item.title || item.pillar) && (
                          <div style={{
                            fontSize: '9px', color: '#444', marginTop: '1px',
                            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                          }}>
                            {item.title || item.pillar}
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
        <div style={{ marginBottom: '40px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', color: '#333' }}>PLATFORMS:</span>
          {Object.entries(PLATFORM_COLORS).map(([p, c]) => (
            <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: c }} />
              <span style={{ fontSize: '11px', color: '#555', textTransform: 'capitalize' }}>{p}</span>
            </div>
          ))}
        </div>

        {/* Draft topic review section */}
        {loaded && draftItems.length > 0 && !generationTriggered && (
          <div>
            {/* Action bar */}
            <div style={{
              ...section,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              borderColor: '#C4956A33', background: '#1a140e',
            }}>
              <div>
                <div style={{ fontSize: '14px', color: '#C4956A', fontWeight: '500', marginBottom: '4px' }}>
                  {draftItems.length} content piece{draftItems.length > 1 ? 's' : ''} awaiting review
                </div>
                <div style={{ fontSize: '12px', color: '#555' }}>
                  Review each topic below. Approve the calendar to start generating all content immediately.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0 }}>
                <button
                  onClick={() => setShowRejectForm(v => !v)}
                  style={{
                    padding: '8px 16px', background: 'transparent',
                    border: '1px solid #3a3a3a', borderRadius: '8px',
                    color: '#666', fontSize: '12px', cursor: 'pointer',
                  }}
                >
                  Reject & regenerate
                </button>
                <button
                  onClick={activateCalendar}
                  disabled={activating || !calendar?.id}
                  style={{
                    padding: '8px 20px',
                    background: '#1a2e20', border: '1px solid #8DB4A044',
                    borderRadius: '8px', color: '#8DB4A0',
                    fontSize: '12px', cursor: 'pointer',
                    opacity: activating || !calendar?.id ? 0.6 : 1,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {activating ? 'Starting…' : 'Approve & start generation ✓'}
                </button>
              </div>
            </div>

            {activateError && (
              <div style={{ padding: '12px 16px', background: '#2a1414', border: '1px solid #e8746144', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', color: '#e87461' }}>
                {activateError}
              </div>
            )}

            {/* Rejection form */}
            {showRejectForm && (
              <div style={{ ...section, borderColor: '#3a3a3a', marginBottom: '16px' }}>
                <div style={{ fontSize: '13px', color: '#888', marginBottom: '10px' }}>
                  Describe what should change in the regenerated calendar:
                </div>
                <textarea
                  value={rejectFeedback}
                  onChange={e => setRejectFeedback(e.target.value)}
                  placeholder="e.g. Too many promotional posts — add more educational content. Fewer reels, more carousels. Make sure to include the product launch on the 20th."
                  style={{
                    width: '100%', minHeight: '80px', background: '#111',
                    border: '1px solid #2a2a2a', borderRadius: '8px',
                    color: '#e0ddd8', fontSize: '13px', padding: '10px 12px',
                    resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                  <button onClick={() => setShowRejectForm(false)} style={{ padding: '7px 16px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#555', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
                  <button
                    onClick={rejectCalendar}
                    disabled={rejecting || !rejectFeedback.trim()}
                    style={{ padding: '7px 18px', background: '#2a1414', border: '1px solid #e8746144', borderRadius: '8px', color: '#e87461', fontSize: '12px', cursor: 'pointer', opacity: rejecting || !rejectFeedback.trim() ? 0.6 : 1 }}
                  >
                    {rejecting ? 'Sending…' : 'Send for regeneration'}
                  </button>
                </div>
              </div>
            )}

            {/* Draft topic cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {draftItems.map((item: any) => (
                <div key={item.id} style={{
                  background: '#111', border: '1px solid #1e1e1e',
                  borderRadius: '10px', padding: '18px 20px',
                }}>
                  {/* Header row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {/* Meta badges */}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10px', letterSpacing: '1px', color: '#444' }}>
                          {item.scheduled_at ? formatDate(item.scheduled_at) : '—'}
                        </span>
                        <span style={{
                          fontSize: '10px', padding: '2px 8px', borderRadius: '4px',
                          background: `${PLATFORM_COLORS[item.platform] || '#555'}22`,
                          color: PLATFORM_COLORS[item.platform] || '#666',
                          border: `1px solid ${PLATFORM_COLORS[item.platform] || '#555'}33`,
                          textTransform: 'capitalize',
                        }}>
                          {CONTENT_TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                        </span>
                        {item.pillar && (
                          <span style={{ fontSize: '10px', color: '#444', padding: '2px 8px', background: '#1a1a1a', borderRadius: '4px', border: '1px solid #2a2a2a' }}>
                            {item.pillar}
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      {item.title && (
                        <div style={{ fontSize: '15px', fontWeight: '500', color: '#e0ddd6', marginBottom: '8px', lineHeight: '1.4' }}>
                          {item.title}
                        </div>
                      )}

                      {/* Direction — the creative brief */}
                      {item.direction && (
                        <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.7', marginBottom: item.rationale ? '10px' : 0 }}>
                          {item.direction}
                        </div>
                      )}

                      {/* Rationale — why this piece in the month arc */}
                      {item.rationale && (
                        <div style={{
                          fontSize: '12px', color: '#444', lineHeight: '1.6',
                          fontStyle: 'italic', paddingTop: '8px',
                          borderTop: '1px solid #1e1e1e', marginTop: '4px',
                        }}>
                          {item.rationale}
                        </div>
                      )}
                    </div>

                    {/* Discard button */}
                    <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '90px' }}>
                      <Link
                        href={`/clients/${clientId}/content/${item.id}`}
                        style={{
                          display: 'block', textAlign: 'center',
                          padding: '7px 14px', background: '#1a1a1a',
                          border: '1px solid #2a2a2a', borderRadius: '7px',
                          color: '#888', fontSize: '12px', textDecoration: 'none',
                        }}
                      >
                        View brief
                      </Link>
                      <button
                        onClick={() => setDiscardOpen(discardOpen === item.id ? null : item.id)}
                        style={{
                          padding: '7px 14px', background: 'transparent',
                          border: '1px solid #2a2a2a', borderRadius: '7px',
                          color: '#444', fontSize: '12px', cursor: 'pointer',
                        }}
                      >
                        Discard
                      </button>
                    </div>
                  </div>

                  {/* Inline discard feedback */}
                  {discardOpen === item.id && (
                    <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #1e1e1e' }}>
                      <div style={{ fontSize: '12px', color: '#555', marginBottom: '8px' }}>
                        Optional: note why you&apos;re removing this (not regenerated, just for records)
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          value={discardFeedback[item.id] || ''}
                          onChange={e => setDiscardFeedback(prev => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="Too promotional, already covered this pillar, etc."
                          style={{
                            flex: 1, background: '#111', border: '1px solid #2a2a2a',
                            borderRadius: '7px', color: '#e0ddd8', fontSize: '12px',
                            padding: '8px 12px',
                          }}
                        />
                        <button
                          onClick={() => discardItem(item.id)}
                          style={{ padding: '7px 14px', background: '#2a1414', border: '1px solid #e8746133', borderRadius: '7px', color: '#e87461', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          Confirm discard
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Generation in progress state */}
        {loaded && generationTriggered && (
          <div style={{ ...section, borderColor: '#8DB4A033', background: '#0f1e16', textAlign: 'center', padding: '32px' }}>
            <div style={{ fontSize: '14px', color: '#8DB4A0', marginBottom: '8px' }}>
              Generation in progress
            </div>
            <div style={{ fontSize: '13px', color: '#555' }}>
              Content is being created — check the review queue on the dashboard as pieces become ready.
            </div>
            <Link href="/dashboard" style={{ display: 'inline-block', marginTop: '16px', padding: '8px 20px', background: '#1a2e20', border: '1px solid #8DB4A033', borderRadius: '8px', color: '#8DB4A0', fontSize: '12px', textDecoration: 'none' }}>
              Go to review queue →
            </Link>
          </div>
        )}

        {loaded && !calendar && (
          <div style={{ ...section, textAlign: 'center', padding: '40px' }}>
            <div style={{ fontSize: '14px', color: '#444', marginBottom: '8px' }}>No calendar generated yet for {monthName}</div>
            <div style={{ fontSize: '12px', color: '#333' }}>WF-01 runs on the 1st of each month, or trigger it manually from n8n.</div>
          </div>
        )}

        {loaded && calendar && !generationTriggered && draftItems.length === 0 && items.length === 0 && (
          <div style={{ ...section, textAlign: 'center', padding: '40px' }}>
            <div style={{ fontSize: '14px', color: '#444' }}>Calendar approved — all items are in the generation queue.</div>
          </div>
        )}

      </div>
    </div>
  )
}
