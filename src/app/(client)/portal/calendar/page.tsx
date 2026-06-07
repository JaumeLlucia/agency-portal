'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#2D4530',
  tiktok:    '#5E4B3B',
  linkedin:  '#6B7B84',
  facebook:  '#8DA08F',
}

const CONTENT_TYPE_ICONS: Record<string, string> = {
  post: '▪', carousel: '⊞', reel: '▶', story: '◎', video: '▶', article: '≡',
}

const DISPLAY = 'var(--font-display)'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function ClientCalendarPage() {
  const [, setClient] = useState<{ id: string } | null>(null)
  const [view, setView] = useState<'plan' | 'calendar'>('plan')
  const [currentMonth, setCurrentMonth] = useState(new Date().toISOString().slice(0, 7))

  const [draftItems, setDraftItems] = useState<any[]>([])
  const [activeItems, setActiveItems] = useState<any[]>([])
  const [approving, setApproving] = useState<string | null>(null)
  const [bulkApproving, setBulkApproving] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [reviseOpenId, setReviseOpenId] = useState<string | null>(null)
  const [reviseNotes, setReviseNotes] = useState<Record<string, string>>({})

  useEffect(() => { loadData() }, [currentMonth])

  async function loadData() {
    const res = await fetch('/api/portal/items')
    if (!res.ok) return
    const { client: clientData, items } = await res.json()
    if (!clientData) return
    setClient(clientData)

    const [y, m] = currentMonth.split('-').map(Number)
    const inMonth = (items || [])
      .filter((i: any) => {
        if (!i.scheduled_at) return false
        const d = new Date(i.scheduled_at)
        return d.getFullYear() === y && d.getMonth() + 1 === m
      })
      .sort((a: any, b: any) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())

    const drafts = inMonth.filter((i: any) => i.status === 'draft')
    setDraftItems(drafts)
    setActiveItems(inMonth.filter((i: any) => !['draft', 'rejected', 'discarded'].includes(i.status)))
    setLoaded(true)
    if (drafts.length > 0) setView('plan')
  }

  async function approveItem(item_id: string) {
    setApproving(item_id)
    try {
      await fetch('/api/portal/calendar/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id, action: 'approve' }) })
      setDraftItems(prev => prev.filter(i => i.id !== item_id))
    } finally { setApproving(null) }
  }
  async function rejectItem(item_id: string) {
    setApproving(item_id + '_reject')
    try {
      await fetch('/api/portal/calendar/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id, action: 'discard' }) })
      setDraftItems(prev => prev.filter(i => i.id !== item_id))
    } finally { setApproving(null) }
  }
  async function reviseItem(item_id: string) {
    const notes = (reviseNotes[item_id] || '').trim()
    if (!notes) return
    setApproving(item_id + '_revise')
    try {
      const res = await fetch('/api/portal/calendar/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id, action: 'revise', notes }) })
      if (res.ok) { setReviseOpenId(null); setReviseNotes(prev => ({ ...prev, [item_id]: '' })); await loadData() }
    } finally { setApproving(null) }
  }
  async function approveAll() {
    setBulkApproving(true)
    try {
      await fetch('/api/portal/calendar/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month: currentMonth }) })
      setDraftItems([])
    } finally { setBulkApproving(false) }
  }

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
    ;(byDay[d] ||= []).push(item)
  })
  const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  const navBtn: React.CSSProperties = { background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 8, color: 'var(--skapa-bark)', padding: '6px 12px', cursor: 'pointer', fontSize: 13 }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '48px clamp(20px,4vw,24px)' }}>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: DISPLAY, fontSize: 'clamp(26px,3.5vw,40px)', fontWeight: 300, color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 4 }}>{monthName}</h1>
          {draftItems.length > 0 && (
            <p style={{ fontSize: 13, color: 'var(--skapa-bark)', margin: 0 }}>{draftItems.length} topic{draftItems.length > 1 ? 's' : ''} awaiting your approval</p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setCurrentMonth(new Date(y, m - 2, 1).toISOString().slice(0, 7))} style={navBtn}>←</button>
          <button onClick={() => setCurrentMonth(new Date(y, m, 1).toISOString().slice(0, 7))} style={navBtn}>→</button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 10, padding: 4, width: 'fit-content' }}>
        {[{ key: 'plan', label: `Content plan${draftItems.length > 0 ? ` (${draftItems.length})` : ''}` }, { key: 'calendar', label: 'Calendar' }].map(tab => (
          <button key={tab.key} onClick={() => setView(tab.key as 'plan' | 'calendar')}
            style={{ padding: '8px 18px', background: view === tab.key ? 'var(--skapa-forest)' : 'transparent', border: 'none', borderRadius: 7, color: view === tab.key ? 'var(--skapa-bg)' : 'var(--skapa-slate)', fontSize: 13, cursor: 'pointer', fontWeight: view === tab.key ? 500 : 400 }}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* PLAN VIEW */}
      {view === 'plan' && (
        draftItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--skapa-slate)' }}>
            {loaded ? 'No topics awaiting approval this month.' : 'Loading…'}
          </div>
        ) : (
          <>
            <div style={{ background: 'rgba(45,69,48,0.05)', border: '1px solid var(--skapa-forest)', borderRadius: 'var(--r-md)', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 13, color: 'var(--skapa-forest)', fontWeight: 600, marginBottom: 2 }}>Review the {draftItems.length} planned topics below</div>
                <div style={{ fontSize: 12.5, color: 'var(--skapa-slate)' }}>Once approved, content is generated automatically within minutes.</div>
              </div>
              <button onClick={approveAll} disabled={bulkApproving} style={{ padding: '9px 20px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 12.5, cursor: 'pointer', fontWeight: 500, opacity: bulkApproving ? 0.6 : 1, whiteSpace: 'nowrap' }}>
                {bulkApproving ? 'Approving…' : 'Approve all'}
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {draftItems.map(item => (
                <div key={item.id} style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 'var(--r-md)', padding: '18px 20px', display: 'grid', gridTemplateColumns: '1fr auto', gap: 20, alignItems: 'start' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}1A`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', textTransform: 'capitalize', fontWeight: 500 }}>
                        {CONTENT_TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                      </span>
                      {item.platforms?.length > 1 && item.platforms.filter((p: string) => p !== item.platform).map((p: string) => (
                        <span key={p} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, background: `${PLATFORM_COLORS[p] || '#6B7B84'}1A`, color: PLATFORM_COLORS[p] || '#6B7B84', textTransform: 'capitalize' }}>{p}</span>
                      ))}
                      {item.pillar && <span style={{ fontSize: 11, color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{item.pillar}</span>}
                      {item.scheduled_at && <span style={{ fontSize: 11, color: 'var(--skapa-slate)', marginLeft: 'auto' }}>{formatDate(item.scheduled_at)}</span>}
                    </div>
                    {item.title && <div style={{ fontFamily: DISPLAY, fontSize: 17, color: 'var(--skapa-forest)', marginBottom: 8, lineHeight: 1.3 }}>{item.title}</div>}
                    {item.direction && <div style={{ fontSize: 13, color: 'var(--skapa-bark)', lineHeight: 1.65 }}>{item.direction}</div>}
                    {item.rationale && <div style={{ fontSize: 12, color: 'var(--skapa-slate)', lineHeight: 1.6, fontStyle: 'italic', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--skapa-border)' }}>{item.rationale}</div>}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 124 }}>
                    <button onClick={() => approveItem(item.id)} disabled={!!approving} style={{ padding: '8px 14px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 12.5, cursor: 'pointer', fontWeight: 500, opacity: approving === item.id ? 0.6 : 1 }}>{approving === item.id ? '…' : 'Approve ✓'}</button>
                    <button onClick={() => setReviseOpenId(reviseOpenId === item.id ? null : item.id)} disabled={!!approving} style={{ padding: '8px 14px', background: '#fff', border: '1px solid var(--skapa-bark)', borderRadius: 100, color: 'var(--skapa-bark)', fontSize: 12.5, cursor: 'pointer' }}>Revise</button>
                    <button onClick={() => rejectItem(item.id)} disabled={!!approving} style={{ padding: '8px 14px', background: 'transparent', border: '1px solid var(--skapa-border)', borderRadius: 100, color: 'var(--skapa-slate)', fontSize: 12.5, cursor: 'pointer', opacity: approving === item.id + '_reject' ? 0.6 : 1 }}>Discard</button>
                  </div>

                  {reviseOpenId === item.id && (
                    <div style={{ gridColumn: '1 / -1', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--skapa-border)' }}>
                      <div style={{ fontSize: 12.5, color: 'var(--skapa-bark)', marginBottom: 8 }}>Tell us what should change. We&apos;ll rewrite the brief — same date, new direction.</div>
                      <textarea value={reviseNotes[item.id] || ''} onChange={e => setReviseNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="e.g. Less promotional, more storytelling. Mention the wood-fired oven." rows={3}
                        style={{ width: '100%', background: 'var(--skapa-bg)', border: '1px solid var(--skapa-border)', borderRadius: 8, color: 'var(--skapa-fg)', fontSize: 12.5, padding: '8px 10px', resize: 'vertical', boxSizing: 'border-box', fontFamily: 'var(--font-body)' }} />
                      <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
                        <button onClick={() => setReviseOpenId(null)} style={{ padding: '7px 14px', background: 'transparent', border: '1px solid var(--skapa-border)', borderRadius: 100, color: 'var(--skapa-slate)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                        <button onClick={() => reviseItem(item.id)} disabled={!(reviseNotes[item.id] || '').trim() || approving === item.id + '_revise'} style={{ padding: '7px 16px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 12, cursor: 'pointer', fontWeight: 500, opacity: !(reviseNotes[item.id] || '').trim() ? 0.5 : 1 }}>
                          {approving === item.id + '_revise' ? 'Rewriting…' : 'Rewrite brief'}
                        </button>
                      </div>
                    </div>
                  )}
                  {(item.brief_revision_count ?? 0) > 0 && (
                    <div style={{ gridColumn: '1 / -1', marginTop: 8, fontSize: 10, color: 'var(--skapa-bark)', letterSpacing: '0.08em' }}>REVISED ×{item.brief_revision_count}</div>
                  )}
                </div>
              ))}
            </div>
          </>
        )
      )}

      {/* CALENDAR VIEW */}
      {view === 'calendar' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} style={{ fontSize: 11, color: 'var(--skapa-slate)', textAlign: 'center', padding: '8px 0', letterSpacing: '0.06em' }}>{d}</div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
            {cells.map((day, i) => {
              const today = new Date()
              const isToday = day === today.getDate() && y === today.getFullYear() && m - 1 === today.getMonth()
              const dayItems = day ? byDay[day] || [] : []
              return (
                <div key={i} style={{ minHeight: 92, background: day ? '#fff' : 'transparent', border: day ? `1px solid ${isToday ? 'var(--skapa-forest)' : 'var(--skapa-border)'}` : 'none', borderRadius: 8, padding: 8 }}>
                  {day && (
                    <>
                      <div style={{ fontSize: 12, color: isToday ? 'var(--skapa-bg)' : 'var(--skapa-bark)', fontWeight: isToday ? 600 : 400, marginBottom: 6, width: 22, height: 22, borderRadius: '50%', background: isToday ? 'var(--skapa-forest)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{day}</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {dayItems.map((item: any) => (
                          <Link key={item.id} href={`/portal/content#item-${item.id}`} style={{ display: 'block', fontSize: 10, padding: '3px 6px', borderRadius: 4, background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}1A`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', textDecoration: 'none' }} title={item.title || item.content_type}>
                            {CONTENT_TYPE_ICONS[item.content_type] || ''} {item.title || item.pillar || item.content_type}{item.status === 'published' && ' ✓'}
                          </Link>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div style={{ marginTop: 24, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {Object.entries(PLATFORM_COLORS).map(([platform, color]) => (
              <div key={platform} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
                <span style={{ fontSize: 11, color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{platform}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
