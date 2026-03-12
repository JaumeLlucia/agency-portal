'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  in_review: 'Needs review',
  approved: 'Approved',
  published: 'Published',
  revision_requested: 'Revision requested',
  failed: 'Failed',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#555',
  scheduled: '#8AA8D4',
  in_review: '#C4956A',
  approved: '#8DB4A0',
  published: '#8DB4A0',
  revision_requested: '#e87461',
  failed: '#e87461',
}

const PLATFORM_ICONS: Record<string, string> = {
  instagram: '◈',
  linkedin: '◆',
  tiktok: '◉',
  facebook: '◧',
}

export default function ContentDetailPage() {
  const params = useParams()
  const clientId = params.id as string
  const itemId = params.item_id as string

  const [item, setItem] = useState<any>(null)
  const [client, setClient] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [revisionNotes, setRevisionNotes] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const [ir, cr] = await Promise.all([
          fetch(`/api/content/items/${itemId}`),
          fetch(`/api/clients/${clientId}`),
        ])

        const iData = await ir.json()
        const cData = await cr.json()

        if (!ir.ok || !iData.item) {
          setLoadError(iData.error || 'Content item not found')
          setLoading(false)
          return
        }

        setItem(iData.item)
        setClient(cData.client || null)
        setCaption(iData.item.caption || '')
        setHashtags((iData.item.hashtags || []).join(', '))
        setScheduledAt(iData.item.scheduled_at ? iData.item.scheduled_at.slice(0, 16) : '')
      } catch (e: any) {
        setLoadError(e.message || 'Failed to load')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [itemId, clientId])

  async function patch(updates: Record<string, any>) {
    const res = await fetch(`/api/content/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
    const data = await res.json()
    if (res.ok && data.item) setItem(data.item)
    return res.ok
  }

  async function saveEdits() {
    setSaving(true)
    setError('')
    const ok = await patch({
      caption: caption.trim(),
      hashtags: hashtags.split(',').map((s: string) => s.trim()).filter(Boolean),
      scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    })
    if (!ok) setError('Save failed')
    else { setSuccess('Saved'); setTimeout(() => setSuccess(''), 2000) }
    setSaving(false)
  }

  async function approve() {
    setSaving(true)
    setError('')
    await patch({
      caption: caption.trim(),
      hashtags: hashtags.split(',').map((s: string) => s.trim()).filter(Boolean),
    })
    const ok = await patch({ status: 'approved' })
    if (ok) setSuccess('Approved ✓')
    else setError('Approve failed')
    setSaving(false)
  }

  async function requestRevision() {
    if (!revisionNotes.trim()) {
      setError('Add revision notes before requesting')
      return
    }
    setSaving(true)
    const ok = await patch({
      status: 'revision_requested',
      revision_notes: revisionNotes.trim().slice(0, 1000),
    })
    if (ok) setSuccess('Revision requested')
    setSaving(false)
  }

  async function publishNow() {
    if (!item) return
    setPublishing(true)
    setError('')
    const endpoint = item.platform === 'linkedin'
      ? '/api/publish/linkedin'
      : '/api/publish/instagram'

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId }),
    })
    const data = await res.json()

    if (res.ok) {
      setItem((prev: any) => ({ ...prev, status: 'published', published_at: new Date().toISOString() }))
      setSuccess('Published ✓')
    } else {
      setError(data.error || 'Publish failed')
    }
    setPublishing(false)
  }

  async function regenerate() {
    if (!item) return
    setSaving(true)
    setError('')
    const res = await fetch('/api/content/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        platform: item.platform,
        content_type: item.content_type,
        pillar: item.pillar,
        direction: item.direction,
      }),
    })
    const data = await res.json()
    if (res.ok) {
      setCaption(data.caption || '')
      setHashtags((data.hashtags || []).join(', '))
      setItem((prev: any) => ({ ...prev, image_prompt: data.image_prompt }))
    } else {
      setError(data.error || 'Regeneration failed')
    }
    setSaving(false)
  }

  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px', color: '#f0ede6',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
    fontFamily: 'system-ui, sans-serif',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#444' }}>Loading...</span>
    </div>
  )

  if (loadError || !item) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
      <span style={{ color: '#555', fontSize: '14px' }}>{loadError || 'Content item not found'}</span>
      <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px' }}>← Back to client</a>
    </div>
  )

  const isPublished = item.status === 'published'
  const canPublish = item.status === 'approved'

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← {client?.name || 'Client'}</a>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '11px', textTransform: 'capitalize' as const }}>
            {PLATFORM_ICONS[item.platform] || '○'} {item.platform} · {item.content_type}
          </span>
          <span style={{
            fontSize: '10px', padding: '2px 8px', borderRadius: '3px',
            background: `${STATUS_COLORS[item.status] || '#555'}22`,
            color: STATUS_COLORS[item.status] || '#555',
            border: `1px solid ${STATUS_COLORS[item.status] || '#555'}44`,
          }}>
            {STATUS_LABELS[item.status] || item.status}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#8DB4A0' }}>{success}</span>}
          {!isPublished && (
            <button onClick={saveEdits} disabled={saving} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#666', fontSize: '13px', cursor: 'pointer' }}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          )}
          {canPublish && (
            <button onClick={publishNow} disabled={publishing} style={{ padding: '8px 16px', background: '#1a2a1a', border: '1px solid #3a5a3a', borderRadius: '8px', color: '#8DB4A0', fontSize: '13px', cursor: 'pointer' }}>
              {publishing ? 'Publishing...' : '→ Publish now'}
            </button>
          )}
          {item.status === 'in_review' && (
            <button onClick={approve} disabled={saving} style={{ padding: '8px 16px', background: '#f0ede6', border: 'none', borderRadius: '8px', color: '#0f0f0f', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}>
              ✓ Approve
            </button>
          )}
        </div>
      </div>

      {error && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#2a1a1a', border: '1px solid #5a2a2a', borderRadius: '8px', padding: '12px 16px', fontSize: '14px', color: '#e87461' }}>
            {error}
          </div>
        </div>
      )}

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px', display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '32px' }}>

        {/* Left — Preview */}
        <div>
          {item.image_url ? (
            <img src={item.image_url} alt="" style={{ width: '100%', borderRadius: '12px', border: '1px solid #1e1e1e', display: 'block' }} />
          ) : (
            <div style={{ width: '100%', aspectRatio: '1', background: '#141414', border: '1px dashed #2a2a2a', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: '13px', color: '#333' }}>No image generated</span>
            </div>
          )}

          {item.image_prompt && (
            <div style={{ marginTop: '12px', padding: '12px', background: '#0a0a0a', borderRadius: '8px', border: '1px solid #1a1a1a' }}>
              <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#333', marginBottom: '6px' }}>IMAGE PROMPT</div>
              <p style={{ fontSize: '12px', color: '#444', margin: 0, lineHeight: 1.5 }}>{item.image_prompt}</p>
            </div>
          )}

          <div style={{ marginTop: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {[
              { label: 'Platform', value: item.platform },
              { label: 'Type', value: item.content_type },
              { label: 'Pillar', value: item.pillar || '—' },
              { label: 'Model', value: item.ai_model || '—' },
              { label: 'Published', value: item.published_at ? new Date(item.published_at).toLocaleDateString() : '—' },
              { label: 'Created', value: new Date(item.created_at).toLocaleDateString() },
            ].map(({ label, value }) => (
              <div key={label} style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '8px', padding: '10px 12px' }}>
                <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', marginBottom: '3px' }}>{label.toUpperCase()}</div>
                <div style={{ fontSize: '13px', color: '#888', textTransform: 'capitalize' as const }}>{value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right — Edit */}
        <div>
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Caption</span>
              <span style={{ color: '#333', letterSpacing: 0, textTransform: 'none' as const }}>{caption.length}/2200</span>
            </div>
            <textarea
              style={{ ...input, minHeight: '180px', resize: 'vertical' as const }}
              value={caption}
              onChange={e => setCaption(e.target.value.slice(0, 2200))}
              disabled={isPublished}
            />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
              Hashtags <span style={{ color: '#333', letterSpacing: 0, textTransform: 'none' as const }}>comma separated, no #</span>
            </div>
            <input
              style={input}
              value={hashtags}
              onChange={e => setHashtags(e.target.value)}
              disabled={isPublished}
              placeholder="wellness, healthylifestyle, nutrition"
            />
            {hashtags && (
              <div style={{ marginTop: '8px', fontSize: '13px', color: '#555', lineHeight: 1.6 }}>
                {hashtags.split(',').map((h: string) => h.trim()).filter(Boolean).map((h: string) => `#${h}`).join(' ')}
              </div>
            )}
          </div>

          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px' }}>Schedule</div>
            <input
              type="datetime-local"
              style={input}
              value={scheduledAt}
              onChange={e => setScheduledAt(e.target.value)}
              disabled={isPublished}
            />
          </div>

          {!isPublished && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px' }}>Revision notes</div>
              <textarea
                style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
                value={revisionNotes}
                onChange={e => setRevisionNotes(e.target.value.slice(0, 1000))}
                placeholder="What needs to change..."
              />
              <button
                onClick={requestRevision}
                disabled={saving || !revisionNotes.trim()}
                style={{ marginTop: '8px', padding: '8px 16px', background: 'transparent', border: '1px solid #5a2a2a', borderRadius: '8px', color: '#e87461', fontSize: '13px', cursor: 'pointer' }}
              >
                Request revision
              </button>
            </div>
          )}

          {item.revision_notes && (
            <div style={{ marginBottom: '20px', padding: '12px 16px', background: '#1a0a0a', border: '1px solid #3a1a1a', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: '#555', marginBottom: '6px' }}>PREVIOUS NOTES</div>
              <p style={{ fontSize: '13px', color: '#888', margin: 0 }}>{item.revision_notes}</p>
            </div>
          )}

          {!isPublished && (
            <button
              onClick={regenerate}
              disabled={saving}
              style={{ padding: '10px 20px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#555', fontSize: '13px', cursor: 'pointer' }}
            >
              ↺ Regenerate caption
            </button>
          )}
        </div>
      </div>
    </div>
  )
}