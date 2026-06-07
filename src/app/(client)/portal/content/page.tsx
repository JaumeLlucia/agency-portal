'use client'

import { useState, useEffect } from 'react'

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#2D4530',
  tiktok:    '#5E4B3B',
  linkedin:  '#6B7B84',
  facebook:  '#6B7B84',
}

const STATUS_COLORS: Record<string, string> = {
  in_review:          '#5E4B3B',
  client_review:      '#2D4530',
  approved:           '#2D4530',
  revision_requested: '#9b3b2f',
  published:          '#2D4530',
  rejected:           '#6B7B84',
}

const DISPLAY = 'var(--font-display)'

function formatScheduled(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })
}

type Item = {
  id: string
  platform: string
  platforms?: string[]
  content_type: string
  status: string
  caption: string | null
  image_url: string | null
  hashtags?: string[]
  scheduled_at: string | null
  published_at: string | null
  created_at: string
  title?: string | null
}

export default function ClientContentPage() {
  const [, setClientId] = useState<string | null>(null)
  const [reviewItems, setReviewItems] = useState<Item[]>([])
  const [otherItems, setOtherItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)

  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({})
  const [showRevisionForm, setShowRevisionForm] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const res = await fetch('/api/portal/items')
    if (!res.ok) return
    const { client, items } = await res.json()
    if (!client) return
    setClientId(client.id)

    const visible: Item[] = (items || []).filter(
      (i: Item) => !['draft', 'pending_generation', 'rejected'].includes(i.status)
    )
    setReviewItems(visible.filter(i => i.status === 'client_review'))
    setOtherItems(visible.filter(i => i.status !== 'client_review'))
    setLoaded(true)
  }

  async function approveItem(item_id: string) {
    setActionLoading(item_id)
    try {
      await fetch('/api/portal/content/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'approve' }),
      })
      setReviewItems(prev => prev.filter(i => i.id !== item_id))
      await loadData()
    } finally { setActionLoading(null) }
  }

  async function requestRevision(item_id: string) {
    const notes = revisionNotes[item_id] || ''
    if (!notes.trim()) { setShowRevisionForm(item_id); return }
    setActionLoading(item_id + '_rev')
    try {
      await fetch('/api/portal/content/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'revision', notes }),
      })
      setReviewItems(prev => prev.filter(i => i.id !== item_id))
      setShowRevisionForm(null)
      await loadData()
    } finally { setActionLoading(null) }
  }

  function renderPlatformBadges(item: Item) {
    const all = item.platforms?.length ? item.platforms : [item.platform]
    return all.map(p => (
      <span key={p} style={{
        fontSize: 11, padding: '2px 8px', borderRadius: 4,
        background: `${PLATFORM_COLORS[p] || '#6B7B84'}1A`,
        color: PLATFORM_COLORS[p] || '#6B7B84', textTransform: 'capitalize', fontWeight: 500,
      }}>{p}</span>
    ))
  }

  function renderItem(item: Item, isReview: boolean) {
    const isLoading = actionLoading === item.id || actionLoading === item.id + '_rev'
    return (
      <div key={item.id} id={`item-${item.id}`} style={{
        background: isReview ? 'rgba(45,69,48,0.04)' : '#fff',
        border: `1px solid ${isReview ? 'var(--skapa-forest)' : 'var(--skapa-border)'}`,
        borderRadius: 'var(--r-md)', padding: 20, scrollMarginTop: 90,
        display: 'grid', gridTemplateColumns: '90px 1fr auto', gap: 20, alignItems: 'start',
      }}>
        {item.image_url ? (
          <img src={item.image_url} alt="" style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 8, display: 'block' }} />
        ) : (
          <div style={{ width: 90, height: 90, background: 'var(--skapa-linen)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 10, color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{item.content_type}</span>
          </div>
        )}

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            {renderPlatformBadges(item)}
            <span style={{ fontSize: 11, color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{item.content_type}</span>
            {item.scheduled_at && <span style={{ fontSize: 11, color: 'var(--skapa-slate)', marginLeft: 'auto' }}>{formatScheduled(item.scheduled_at)}</span>}
          </div>

          {item.title && <div style={{ fontFamily: DISPLAY, fontSize: 16, color: 'var(--skapa-forest)', marginBottom: 6 }}>{item.title}</div>}

          <p style={{ fontSize: 13, color: 'var(--skapa-bark)', margin: '0 0 8px', lineHeight: 1.55, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
            {item.caption || 'Caption being generated…'}
          </p>

          {item.hashtags && item.hashtags.length > 0 && (
            <div style={{ fontSize: 11, color: 'var(--skapa-slate)' }}>
              {item.hashtags.slice(0, 5).map((h: string) => `#${h.replace(/^#/, '')}`).join(' ')}
              {item.hashtags.length > 5 && ` +${item.hashtags.length - 5}`}
            </div>
          )}

          {showRevisionForm === item.id && (
            <div style={{ marginTop: 12 }}>
              <textarea autoFocus placeholder="Describe what you'd like changed…"
                value={revisionNotes[item.id] || ''}
                onChange={e => setRevisionNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                style={{ width: '100%', minHeight: 70, background: 'var(--skapa-bg)', border: '1px solid var(--skapa-border)', borderRadius: 8, color: 'var(--skapa-fg)', fontSize: 12.5, padding: 10, resize: 'vertical', lineHeight: 1.5, boxSizing: 'border-box', fontFamily: 'var(--font-body)' }} />
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button onClick={() => requestRevision(item.id)} disabled={isLoading || !(revisionNotes[item.id] || '').trim()} style={{ padding: '7px 16px', background: '#9b3b2f', border: 'none', borderRadius: 100, color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}>Send feedback</button>
                <button onClick={() => setShowRevisionForm(null)} style={{ padding: '7px 16px', background: 'transparent', border: '1px solid var(--skapa-border)', borderRadius: 100, color: 'var(--skapa-slate)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 118 }}>
          {isReview ? (
            <>
              <button onClick={() => approveItem(item.id)} disabled={isLoading} style={{ padding: '8px 14px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 12.5, cursor: 'pointer', fontWeight: 500, opacity: isLoading ? 0.6 : 1 }}>
                {actionLoading === item.id ? '…' : 'Approve ✓'}
              </button>
              <button onClick={() => setShowRevisionForm(item.id)} disabled={isLoading} style={{ padding: '8px 14px', background: '#fff', border: '1px solid var(--skapa-bark)', borderRadius: 100, color: 'var(--skapa-bark)', fontSize: 12.5, cursor: 'pointer' }}>Request edit</button>
              <button onClick={async () => {
                if (!confirm('Discard this piece? It will be removed from your queue.')) return
                await fetch('/api/portal/content/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id: item.id, action: 'discard' }) })
                window.location.reload()
              }} disabled={isLoading} style={{ padding: '8px 14px', background: 'transparent', border: '1px solid var(--skapa-border)', borderRadius: 100, color: 'var(--skapa-slate)', fontSize: 12.5, cursor: 'pointer' }}>Discard</button>
            </>
          ) : (
            <span style={{ fontSize: 11, padding: '5px 10px', borderRadius: 100, textAlign: 'center', background: `${STATUS_COLORS[item.status] || '#6B7B84'}1A`, color: STATUS_COLORS[item.status] || '#6B7B84', whiteSpace: 'nowrap' }}>
              {item.status.replace(/_/g, ' ')}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '48px clamp(20px,4vw,24px)' }}>
      {reviewItems.length > 0 && (
        <>
          <h2 style={{ fontFamily: DISPLAY, fontSize: 'clamp(22px,3vw,30px)', fontWeight: 300, color: 'var(--skapa-forest)', margin: '0 0 16px' }}>
            Awaiting your approval — {reviewItems.length} piece{reviewItems.length > 1 ? 's' : ''}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 44 }}>
            {reviewItems.map(item => renderItem(item, true))}
          </div>
        </>
      )}

      <h1 style={{ fontFamily: DISPLAY, fontSize: 'clamp(26px,3.5vw,40px)', fontWeight: 300, color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 24 }}>
        Content library
      </h1>

      {!loaded ? (
        <p style={{ color: 'var(--skapa-slate)', fontSize: 14 }}>Loading…</p>
      ) : otherItems.length === 0 && reviewItems.length === 0 ? (
        <p style={{ color: 'var(--skapa-slate)', fontSize: 14 }}>No content yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {otherItems.map(item => renderItem(item, false))}
        </div>
      )}
    </div>
  )
}
