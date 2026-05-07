'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
  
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

const CONTENT_TYPE_ICONS: Record<string, string> = {
  post:      '▪',
  carousel:  '⊞',
  reel:      '▶',
  story:     '◎',
  video:     '▶',
  article:   '≡',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function ClientCalendarPage() {
  const [client, setClient] = useState<{ id: string } | null>(null)
  const [view, setView] = useState<'plan' | 'calendar'>('plan')
  const [currentMonth, setCurrentMonth] = useState(new Date().toISOString().slice(0, 7))

  // Draft topic cards (awaiting pre-approval)
  const [draftItems, setDraftItems] = useState<any[]>([])
  // Approved/scheduled/published items
  const [activeItems, setActiveItems] = useState<any[]>([])

  const [approving, setApproving] = useState<string | null>(null)
  const [bulkApproving, setBulkApproving] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [reviseOpenId, setReviseOpenId] = useState<string | null>(null)
  const [reviseNotes, setReviseNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    loadData()
  }, [currentMonth])

  async function loadData() {
    const meRes = await fetch('/api/portal/me')
    if (!meRes.ok) return
    const { client: clientData } = await meRes.json()
    if (!clientData) return
    setClient(clientData)

    const [y, m] = currentMonth.split('-').map(Number)
    const firstDay = new Date(y, m - 1, 1).toISOString()
    const lastDay  = new Date(y, m, 0, 23, 59, 59).toISOString()

    const { data: allItems } = await supabase
      .from('content_items')
      .select('id, platform, platforms, content_type, status, caption, image_url, scheduled_at, title, pillar, direction, rationale, brief_revision_count')
      .eq('client_id', clientData.id)
      .gte('scheduled_at', firstDay)
      .lte('scheduled_at', lastDay)
      .order('scheduled_at', { ascending: true })

    const drafts  = (allItems || []).filter(i => i.status === 'draft')
    const actives = (allItems || []).filter(i => i.status !== 'draft' && i.status !== 'rejected' && i.status !== 'discarded')

    setDraftItems(drafts)
    setActiveItems(actives)
    setLoaded(true)

    // Show plan tab if there are drafts to review
    if (drafts.length > 0) setView('plan')
  }

  async function approveItem(item_id: string) {
    setApproving(item_id)
    try {
      await fetch('/api/portal/calendar/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'approve' }),
      })
      setDraftItems(prev => prev.filter(i => i.id !== item_id))
    } finally {
      setApproving(null)
    }
  }

  async function rejectItem(item_id: string) {
    setApproving(item_id + '_reject')
    try {
      await fetch('/api/portal/calendar/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'discard' }),
      })
      setDraftItems(prev => prev.filter(i => i.id !== item_id))
    } finally {
      setApproving(null)
    }
  }

  async function reviseItem(item_id: string) {
    const notes = (reviseNotes[item_id] || '').trim()
    if (!notes) return
    setApproving(item_id + '_revise')
    try {
      const res = await fetch('/api/portal/calendar/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'revise', notes }),
      })
      if (res.ok) {
        setReviseOpenId(null)
        setReviseNotes(prev => ({ ...prev, [item_id]: '' }))
        // Reload to show the rewritten brief
        await loadData()
      }
    } finally {
      setApproving(null)
    }
  }

  async function approveAll() {
    setBulkApproving(true)
    try {
      await fetch('/api/portal/calendar/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: currentMonth }),
      })
      setDraftItems([])
    } finally {
      setBulkApproving(false)
    }
  }

  // Calendar grid
  const [y, m] = currentMonth.split('-').map(Number)
  const firstDay = new Date(y, m - 1, 1)
  const daysInMonth = new Date(y, m, 0).getDate()
  const startDow = firstDay.getDay()
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - startDow + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })
  const byDay: Record<number, any[]> = {}
  activeItems.forEach(item => {
    if (!item.scheduled_at) return
    const d = new Date(item.scheduled_at).getDate()
    if (!byDay[d]) byDay[d] = []
    byDay[d].push(item)
  })

  const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '40px 24px' }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '400', marginBottom: '4px' }}>{monthName}</h1>
          {draftItems.length > 0 && (
            <p style={{ fontSize: '13px', color: '#C4956A', margin: 0 }}>
              {draftItems.length} topic{draftItems.length > 1 ? 's' : ''} awaiting your approval
            </p>
          )}
        </div>
        {/* Month navigation */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button onClick={() => {
            const d = new Date(y, m - 2, 1)
            setCurrentMonth(d.toISOString().slice(0, 7))
          }} style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: '6px', color: '#666', padding: '6px 12px', cursor: 'pointer', fontSize: '13px' }}>←</button>
          <button onClick={() => {
            const d = new Date(y, m, 1)
            setCurrentMonth(d.toISOString().slice(0, 7))
          }} style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: '6px', color: '#666', padding: '6px 12px', cursor: 'pointer', fontSize: '13px' }}>→</button>
        </div>
      </div>

      {/* Tab toggle */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '24px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
        {[
          { key: 'plan', label: `Content plan${draftItems.length > 0 ? ` (${draftItems.length})` : ''}` },
          { key: 'calendar', label: 'Calendar' },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setView(tab.key as 'plan' | 'calendar')}
            style={{
              padding: '7px 16px',
              background: view === tab.key ? '#222' : 'transparent',
              border: view === tab.key ? '1px solid #2a2a2a' : '1px solid transparent',
              borderRadius: '7px',
              color: view === tab.key ? '#e0ddd8' : '#555',
              fontSize: '13px', cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── PLAN VIEW — draft topic cards ── */}
      {view === 'plan' && (
        <>
          {draftItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 24px', color: '#444' }}>
              {loaded ? 'No topics awaiting approval this month.' : 'Loading…'}
            </div>
          ) : (
            <>
              {/* Bulk approve banner */}
              <div style={{
                background: '#1a140e', border: '1px solid #C4956A33',
                borderRadius: '10px', padding: '16px 20px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                marginBottom: '20px',
              }}>
                <div>
                  <div style={{ fontSize: '13px', color: '#C4956A', fontWeight: '500', marginBottom: '2px' }}>
                    Review the {draftItems.length} planned topics below
                  </div>
                  <div style={{ fontSize: '12px', color: '#555' }}>
                    Once approved, content (caption + image) is generated automatically within minutes.
                  </div>
                </div>
                <button
                  onClick={approveAll}
                  disabled={bulkApproving}
                  style={{
                    padding: '8px 20px', background: '#2a1a0a',
                    border: '1px solid #C4956A66', borderRadius: '8px',
                    color: '#C4956A', fontSize: '12px', cursor: 'pointer',
                    opacity: bulkApproving ? 0.6 : 1, whiteSpace: 'nowrap',
                  }}
                >
                  {bulkApproving ? 'Approving…' : 'Approve all'}
                </button>
              </div>

              {/* Topic cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {draftItems.map(item => (
                  <div key={item.id} style={{
                    background: '#141414', border: '1px solid #1e1e1e',
                    borderRadius: '10px', padding: '18px 20px',
                    display: 'grid', gridTemplateColumns: '1fr auto',
                    gap: '20px', alignItems: 'start',
                  }}>
                    <div>
                      {/* Platform + type + date */}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '11px', padding: '2px 8px', borderRadius: '4px',
                          background: `${PLATFORM_COLORS[item.platform] || '#555'}22`,
                          color: PLATFORM_COLORS[item.platform] || '#555',
                          textTransform: 'capitalize',
                        }}>
                          {CONTENT_TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                        </span>
                        {item.platforms?.length > 1 && item.platforms.filter((p: string) => p !== item.platform).map((p: string) => (
                          <span key={p} style={{
                            fontSize: '11px', padding: '2px 8px', borderRadius: '4px',
                            background: `${PLATFORM_COLORS[p] || '#555'}22`,
                            color: PLATFORM_COLORS[p] || '#555',
                            textTransform: 'capitalize',
                          }}>
                            {p}
                          </span>
                        ))}
                        {item.pillar && (
                          <span style={{ fontSize: '11px', color: '#444', textTransform: 'capitalize' }}>
                            {item.pillar}
                          </span>
                        )}
                        {item.scheduled_at && (
                          <span style={{ fontSize: '11px', color: '#333', marginLeft: 'auto' }}>
                            {formatDate(item.scheduled_at)}
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      {item.title && (
                        <div style={{ fontSize: '14px', color: '#e0ddd8', fontWeight: '500', marginBottom: '8px', lineHeight: '1.4' }}>
                          {item.title}
                        </div>
                      )}

                      {/* Direction / creative brief */}
                      {item.direction && (
                        <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.65' }}>
                          {item.direction}
                        </div>
                      )}

                      {/* Rationale — why this piece in the month plan */}
                      {item.rationale && (
                        <div style={{
                          fontSize: '12px', color: '#444', lineHeight: '1.6',
                          fontStyle: 'italic', marginTop: '10px', paddingTop: '10px',
                          borderTop: '1px solid #1e1e1e',
                        }}>
                          {item.rationale}
                        </div>
                      )}
                    </div>

                    {/* Approve / revise / discard */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '120px' }}>
                      <button
                        onClick={() => approveItem(item.id)}
                        disabled={!!approving}
                        style={{
                          padding: '7px 14px',
                          background: '#1a2e20', border: '1px solid #8DB4A044',
                          borderRadius: '7px', color: '#8DB4A0',
                          fontSize: '12px', cursor: 'pointer',
                          opacity: approving === item.id ? 0.6 : 1,
                        }}
                      >
                        {approving === item.id ? '…' : 'Approve ✓'}
                      </button>
                      <button
                        onClick={() => setReviseOpenId(reviseOpenId === item.id ? null : item.id)}
                        disabled={!!approving}
                        style={{
                          padding: '7px 14px',
                          background: 'transparent', border: '1px solid #C4956A33',
                          borderRadius: '7px', color: '#C4956A',
                          fontSize: '12px', cursor: 'pointer',
                        }}
                      >
                        💬 Revise
                      </button>
                      <button
                        onClick={() => rejectItem(item.id)}
                        disabled={!!approving}
                        style={{
                          padding: '7px 14px',
                          background: 'transparent', border: '1px solid #2a2a2a',
                          borderRadius: '7px', color: '#444',
                          fontSize: '12px', cursor: 'pointer',
                          opacity: approving === item.id + '_reject' ? 0.6 : 1,
                        }}
                      >
                        Discard
                      </button>
                    </div>

                    {/* Revise pop-out */}
                    {reviseOpenId === item.id && (
                      <div style={{ gridColumn: '1 / -1', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #1e1e1e' }}>
                        <div style={{ fontSize: '12px', color: '#C4956A', marginBottom: '8px' }}>
                          Tell us what should change. We'll rewrite the brief — same date, new direction.
                        </div>
                        <textarea
                          value={reviseNotes[item.id] || ''}
                          onChange={e => setReviseNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="e.g. Less promotional, more storytelling. Mention the wood-fired oven."
                          rows={3}
                          style={{ width: '100%', background: '#0f0f0f', border: '1px solid #2a2a2a', borderRadius: '7px', color: '#e0ddd8', fontSize: '12px', padding: '8px 10px', resize: 'vertical', boxSizing: 'border-box' }}
                        />
                        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
                          <button onClick={() => setReviseOpenId(null)} style={{ padding: '6px 12px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '6px', color: '#555', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
                          <button
                            onClick={() => reviseItem(item.id)}
                            disabled={!(reviseNotes[item.id] || '').trim() || approving === item.id + '_revise'}
                            style={{ padding: '6px 14px', background: '#1a1409', border: '1px solid #C4956A66', borderRadius: '6px', color: '#C4956A', fontSize: '12px', cursor: 'pointer', opacity: !(reviseNotes[item.id] || '').trim() ? 0.5 : 1 }}
                          >
                            {approving === item.id + '_revise' ? 'Rewriting…' : 'Rewrite brief'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Revised badge */}
                    {(item.brief_revision_count ?? 0) > 0 && (
                      <div style={{ gridColumn: '1 / -1', marginTop: '8px', fontSize: '10px', color: '#C4956A', letterSpacing: '1px' }}>
                        REVISED ×{item.brief_revision_count}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* ── CALENDAR VIEW ── */}
      {view === 'calendar' && (
        <>
          {/* Day headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '4px' }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} style={{ fontSize: '11px', color: '#444', textAlign: 'center', padding: '8px 0', letterSpacing: '1px' }}>
                {d}
              </div>
            ))}
          </div>

          {/* Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
            {cells.map((day, i) => {
              const today = new Date()
              const isToday = day === today.getDate() && y === today.getFullYear() && m - 1 === today.getMonth()
              const dayItems = day ? byDay[day] || [] : []
              return (
                <div key={i} style={{
                  minHeight: '90px',
                  background: day ? '#141414' : 'transparent',
                  border: day ? `1px solid ${isToday ? '#3a3a3a' : '#1e1e1e'}` : 'none',
                  borderRadius: '8px', padding: '8px',
                }}>
                  {day && (
                    <>
                      <div style={{
                        fontSize: '12px', color: isToday ? '#f0ede6' : '#444',
                        fontWeight: isToday ? '600' : '400', marginBottom: '6px',
                        width: '22px', height: '22px', borderRadius: '50%',
                        background: isToday ? '#2a2a2a' : 'transparent',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        {day}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        {dayItems.map((item: any) => (
                          <Link key={item.id} href={`/portal/content/${item.id}`} style={{
                            display: 'block', fontSize: '10px', padding: '3px 6px', borderRadius: '3px',
                            background: `${PLATFORM_COLORS[item.platform] || '#555'}22`,
                            color: PLATFORM_COLORS[item.platform] || '#555',
                            border: `1px solid ${PLATFORM_COLORS[item.platform] || '#555'}33`,
                            overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                            textDecoration: 'none', cursor: 'pointer',
                          }} title={item.title || item.content_type}>
                            {CONTENT_TYPE_ICONS[item.content_type] || ''} {item.title || item.pillar || item.content_type}
                            {item.status === 'published' && ' ✓'}
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>

          {/* Platform legend */}
          <div style={{ marginTop: '24px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            {Object.entries(PLATFORM_COLORS).map(([platform, color]) => (
              <div key={platform} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: color }} />
                <span style={{ fontSize: '11px', color: '#444', textTransform: 'capitalize' }}>{platform}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
