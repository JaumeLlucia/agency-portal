'use client'

import { useState, useEffect } from 'react'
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

const STATUS_COLORS: Record<string, string> = {
  in_review:          '#C4956A',
  client_review:      '#8AA8D4',
  approved:           '#8DB4A0',
  revision_requested: '#e87461',
  published:          '#8DB4A0',
  rejected:           '#555',
}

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
  const [clientId, setClientId] = useState<string | null>(null)
  const [reviewItems, setReviewItems] = useState<Item[]>([])
  const [otherItems, setOtherItems] = useState<Item[]>([])
  const [loaded, setLoaded] = useState(false)

  // Per-item revision notes
  const [revisionNotes, setRevisionNotes] = useState<Record<string, string>>({})
  const [showRevisionForm, setShowRevisionForm] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    const meRes = await fetch('/api/portal/me')
    if (!meRes.ok) return
    const { client } = await meRes.json()
    if (!client) return
    setClientId(client.id)

    const { data: items } = await supabase
      .from('content_items')
      .select('id, platform, platforms, content_type, status, caption, image_url, hashtags, scheduled_at, published_at, created_at, title')
      .eq('client_id', client.id)
      .not('status', 'in', '("draft","pending_generation","rejected")')
      .order('created_at', { ascending: false })

    const review = (items || []).filter(i => i.status === 'client_review')
    const others = (items || []).filter(i => i.status !== 'client_review')

    setReviewItems(review)
    setOtherItems(others)
    setLoaded(true)
  }

  async function approveItem(item_id: string) {
    setActionLoading(item_id)
    try {
      await fetch('/api/portal/content/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'approve' }),
      })
      setReviewItems(prev => prev.filter(i => i.id !== item_id))
      await loadData()
    } finally {
      setActionLoading(null)
    }
  }

  async function requestRevision(item_id: string) {
    const notes = revisionNotes[item_id] || ''
    if (!notes.trim()) {
      setShowRevisionForm(item_id)
      return
    }
    setActionLoading(item_id + '_rev')
    try {
      await fetch('/api/portal/content/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id, action: 'revision', notes }),
      })
      setReviewItems(prev => prev.filter(i => i.id !== item_id))
      setShowRevisionForm(null)
      await loadData()
    } finally {
      setActionLoading(null)
    }
  }

  function renderPlatformBadges(item: Item) {
    const all = item.platforms?.length
      ? item.platforms
      : [item.platform]
    return all.map(p => (
      <span key={p} style={{
        fontSize: '11px', padding: '2px 8px', borderRadius: '4px',
        background: `${PLATFORM_COLORS[p] || '#555'}22`,
        color: PLATFORM_COLORS[p] || '#555',
        textTransform: 'capitalize',
      }}>{p}</span>
    ))
  }

  function renderItem(item: Item, isReview: boolean) {
    const isLoading = actionLoading === item.id || actionLoading === item.id + '_rev'
    return (
      <div key={item.id} style={{
        background: isReview ? '#0f1a22' : '#141414',
        border: `1px solid ${isReview ? '#8AA8D433' : '#1e1e1e'}`,
        borderRadius: '12px', padding: '20px',
        display: 'grid', gridTemplateColumns: '90px 1fr auto',
        gap: '20px', alignItems: 'start',
      }}>
        {/* Image */}
        {item.image_url ? (
          <img src={item.image_url} alt="" style={{ width: '90px', height: '90px', objectFit: 'cover', borderRadius: '8px', display: 'block' }} />
        ) : (
          <div style={{ width: '90px', height: '90px', background: '#1a1a1a', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '10px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
          </div>
        )}

        {/* Content */}
        <div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap' }}>
            {renderPlatformBadges(item)}
            <span style={{ fontSize: '11px', color: '#444', textTransform: 'capitalize' }}>{item.content_type}</span>
            {item.scheduled_at && (
              <span style={{ fontSize: '11px', color: '#333', marginLeft: 'auto' }}>
                {formatScheduled(item.scheduled_at)}
              </span>
            )}
          </div>

          {item.title && (
            <div style={{ fontSize: '13px', color: '#888', fontStyle: 'italic', marginBottom: '6px' }}>
              {item.title}
            </div>
          )}

          <p style={{
            fontSize: '13px', color: '#777', margin: '0 0 8px', lineHeight: '1.55',
            overflow: 'hidden', display: '-webkit-box',
            WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const,
          }}>
            {item.caption || 'Caption being generated…'}
          </p>

          {item.hashtags && item.hashtags.length > 0 && (
            <div style={{ fontSize: '11px', color: '#3a3a3a' }}>
              {item.hashtags.slice(0, 5).map((h: string) => `#${h.replace(/^#/, '')}`).join(' ')}
              {item.hashtags.length > 5 && ` +${item.hashtags.length - 5}`}
            </div>
          )}

          {/* Revision form */}
          {showRevisionForm === item.id && (
            <div style={{ marginTop: '12px' }}>
              <textarea
                autoFocus
                placeholder="Describe what you'd like changed…"
                value={revisionNotes[item.id] || ''}
                onChange={e => setRevisionNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                style={{
                  width: '100%', minHeight: '70px', background: '#111',
                  border: '1px solid #2a2a2a', borderRadius: '6px',
                  color: '#e0ddd8', fontSize: '12px', padding: '10px',
                  resize: 'vertical', lineHeight: '1.5', boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <button onClick={() => requestRevision(item.id)} disabled={isLoading || !(revisionNotes[item.id] || '').trim()} style={{
                  padding: '6px 14px', background: '#2a1010', border: '1px solid #e8746144',
                  borderRadius: '6px', color: '#e87461', fontSize: '12px', cursor: 'pointer',
                }}>
                  Send feedback
                </button>
                <button onClick={() => setShowRevisionForm(null)} style={{
                  padding: '6px 14px', background: 'transparent', border: '1px solid #2a2a2a',
                  borderRadius: '6px', color: '#555', fontSize: '12px', cursor: 'pointer',
                }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '110px' }}>
          {isReview ? (
            <>
              <button onClick={() => approveItem(item.id)} disabled={isLoading} style={{
                padding: '7px 14px', background: '#1a2e20', border: '1px solid #8DB4A044',
                borderRadius: '7px', color: '#8DB4A0', fontSize: '12px', cursor: 'pointer',
                opacity: isLoading ? 0.6 : 1,
              }}>
                {actionLoading === item.id ? '…' : 'Approve ✓'}
              </button>
              <button onClick={() => setShowRevisionForm(item.id)} disabled={isLoading} style={{
                padding: '7px 14px', background: 'transparent', border: '1px solid #C4956A33',
                borderRadius: '7px', color: '#C4956A', fontSize: '12px', cursor: 'pointer',
              }}>
                💬 Request edit
              </button>
              <button
                onClick={async () => {
                  if (!confirm('Discard this piece? It will be removed from your queue.')) return
                  await fetch('/api/portal/content/approve', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ item_id: item.id, action: 'discard' }),
                  })
                  // Trigger reload via parent — easiest: reload the page
                  window.location.reload()
                }}
                disabled={isLoading}
                style={{ padding: '7px 14px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '7px', color: '#555', fontSize: '12px', cursor: 'pointer' }}
              >
                Discard
              </button>
            </>
          ) : (
            <span style={{
              fontSize: '11px', padding: '4px 10px', borderRadius: '5px', textAlign: 'center',
              background: `${STATUS_COLORS[item.status] || '#555'}22`,
              color: STATUS_COLORS[item.status] || '#555',
              border: `1px solid ${STATUS_COLORS[item.status] || '#555'}44`,
              whiteSpace: 'nowrap',
            }}>
              {item.status.replace(/_/g, ' ')}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px' }}>

      {/* Items awaiting client approval */}
      {reviewItems.length > 0 && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '400', color: '#8AA8D4', margin: 0 }}>
              Awaiting your approval — {reviewItems.length} piece{reviewItems.length > 1 ? 's' : ''}
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '40px' }}>
            {reviewItems.map(item => renderItem(item, true))}
          </div>
        </>
      )}

      {/* Content library */}
      <h1 style={{ fontSize: '22px', fontWeight: '400', marginBottom: '24px' }}>
        Content library
      </h1>

      {!loaded ? (
        <p style={{ color: '#444', fontSize: '14px' }}>Loading…</p>
      ) : otherItems.length === 0 && reviewItems.length === 0 ? (
        <p style={{ color: '#444', fontSize: '14px' }}>No content yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {otherItems.map(item => renderItem(item, false))}
        </div>
      )}
    </div>
  )
}
