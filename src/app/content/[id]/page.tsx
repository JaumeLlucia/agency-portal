'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'

const STATUS_COLORS: Record<string, string> = {
  in_review: '#C4956A',
  approved: '#8DB4A0',
  client_review: '#8AA8D4',
  revision_requested: '#e87461',
  published: '#8DB4A0',
  rejected: '#555',
  generated: '#666',
}

export default function ContentDetailPage() {
  const params = useParams()
  const itemId = params.id as string

  const [item, setItem] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [generatingImage, setGeneratingImage] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [editing, setEditing] = useState(false)
  const [caption, setCaption] = useState('')
  const [revisionNote, setRevisionNote] = useState('')
  const [showRevision, setShowRevision] = useState(false)
  const [imageQuality, setImageQuality] = useState<'schnell' | 'pro'>('schnell')

  useEffect(() => {
    fetch(`/api/content/${itemId}`)
      .then(r => r.json())
      .then(data => {
        setItem(data.item)
        setCaption(data.item?.caption || '')
        setLoading(false)
      })
  }, [itemId])

  async function updateStatus(status: string) {
    setSaving(true)
    setError('')
    const res = await fetch(`/api/content/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    const data = await res.json()
    if (!res.ok) setError(data.error)
    else { setItem({ ...item, status }); setSuccess(`Marked as ${status}`) }
    setSaving(false)
    setTimeout(() => setSuccess(''), 2000)
  }

  async function saveCaption() {
    setSaving(true)
    const res = await fetch(`/api/content/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caption }),
    })
    const data = await res.json()
    if (!res.ok) setError(data.error)
    else { setItem({ ...item, caption }); setEditing(false); setSuccess('Saved') }
    setSaving(false)
    setTimeout(() => setSuccess(''), 2000)
  }

  async function submitRevision() {
    if (!revisionNote.trim()) return
    setSaving(true)
    const res = await fetch(`/api/content/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'revision_requested', revision_notes: revisionNote }),
    })
    if (res.ok) {
      setItem({ ...item, status: 'revision_requested', revision_notes: revisionNote })
      setShowRevision(false)
      setRevisionNote('')
      setSuccess('Revision requested')
    }
    setSaving(false)
    setTimeout(() => setSuccess(''), 2000)
  }

  async function handleGenerateImage() {
    if (!item?.image_prompt) return
    setGeneratingImage(true)
    setError('')

    const res = await fetch('/api/content/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_id: itemId,
        client_id: item.client_id,
        prompt: item.image_prompt,
        platform: item.platform,
        content_type: item.content_type,
        quality: imageQuality,
      }),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Image generation failed')
    } else {
      setItem({ ...item, image_url: data.image_url })
      setSuccess('Image generated')
    }
    setGeneratingImage(false)
    setTimeout(() => setSuccess(''), 3000)
  }

  const input = {
    width: '100%', padding: '12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px',
    color: '#f0ede6', fontSize: '14px', boxSizing: 'border-box' as const, outline: 'none',
  }

  const section = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  const chip = (active: boolean) => ({
    padding: '6px 14px', borderRadius: '6px',
    border: `1px solid ${active ? '#8DB4A0' : '#2a2a2a'}`,
    background: active ? '#8DB4A022' : '#111',
    color: active ? '#8DB4A0' : '#555',
    cursor: 'pointer' as const, fontSize: '12px',
  })

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#444', fontSize: '14px' }}>Loading...</div>
    </div>
  )

  if (!item) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#444', fontSize: '14px' }}>Content not found</div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6' }}>

      {/* Header */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '20px 40px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, background: '#0f0f0f', zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${item.client_id}`} style={{ color: '#444', fontSize: '14px', textDecoration: 'none' }}>← Back</a>
          <span style={{ color: '#2a2a2a' }}>/</span>
          <span style={{ fontSize: '14px', color: '#888', textTransform: 'capitalize' }}>{item.platform} {item.content_type}</span>
          <span style={{
            fontSize: '11px', padding: '3px 10px', borderRadius: '4px',
            background: `${STATUS_COLORS[item.status]}22`,
            color: STATUS_COLORS[item.status],
            border: `1px solid ${STATUS_COLORS[item.status]}44`,
          }}>{item.status.replace('_', ' ')}</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#8DB4A0' }}>✓ {success}</span>}
          {error && <span style={{ fontSize: '13px', color: '#e87461' }}>{error}</span>}
        </div>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Meta tags */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {[item.platform, item.content_type, item.pillar].filter(Boolean).map((tag, i) => (
            <span key={i} style={{ fontSize: '12px', padding: '4px 12px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: '6px', color: '#666', textTransform: 'capitalize' }}>
              {tag}
            </span>
          ))}
          {item.model_used && (
            <span style={{ fontSize: '12px', padding: '4px 12px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: '6px', color: '#333' }}>
              {item.model_used}
            </span>
          )}
        </div>

        {/* Image */}
        <div style={section}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' }}>Image</div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button onClick={() => setImageQuality('schnell')} style={chip(imageQuality === 'schnell')}>
                Schnell ~€0.003
              </button>
              <button onClick={() => setImageQuality('pro')} style={chip(imageQuality === 'pro')}>
                Pro ~€0.05
              </button>
              <button onClick={handleGenerateImage} disabled={generatingImage || !item.image_prompt} style={{
                padding: '6px 16px', background: generatingImage ? '#1a1a1a' : '#f0ede6',
                color: generatingImage ? '#444' : '#0f0f0f', border: 'none',
                borderRadius: '6px', fontSize: '12px', fontWeight: '600',
                cursor: generatingImage ? 'not-allowed' : 'pointer',
              }}>
                {generatingImage ? 'Generating...' : item.image_url ? 'Regenerate' : 'Generate image'}
              </button>
            </div>
          </div>

          {item.image_url ? (
            <img src={item.image_url} alt="Generated content"
              style={{ width: '100%', borderRadius: '8px', display: 'block' }} />
          ) : (
            <div style={{
              height: '200px', background: '#111', borderRadius: '8px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px dashed #2a2a2a',
            }}>
              <span style={{ fontSize: '13px', color: '#333' }}>
                {generatingImage ? 'Generating image...' : 'No image yet — click Generate image'}
              </span>
            </div>
          )}
        </div>

        {/* Caption */}
        <div style={section}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' }}>Caption</div>
            <button onClick={() => setEditing(!editing)} style={{
              background: 'none', border: '1px solid #2a2a2a', borderRadius: '6px',
              color: '#555', fontSize: '12px', padding: '4px 12px', cursor: 'pointer',
            }}>
              {editing ? 'Cancel' : 'Edit'}
            </button>
          </div>
          {editing ? (
            <div>
              <textarea value={caption} onChange={e => setCaption(e.target.value)}
                style={{ ...input, minHeight: '140px', resize: 'vertical', lineHeight: '1.6', marginBottom: '12px' }} />
              <button onClick={saveCaption} disabled={saving} style={{
                padding: '10px 24px', background: '#f0ede6', color: '#0f0f0f',
                border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: 'pointer',
              }}>Save</button>
            </div>
          ) : (
            <p style={{ fontSize: '14px', color: '#ccc', lineHeight: '1.7', whiteSpace: 'pre-wrap', margin: 0 }}>
              {item.caption}
            </p>
          )}
        </div>

        {/* Hashtags */}
        {item.hashtags?.length > 0 && (
          <div style={section}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Hashtags</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {item.hashtags.map((h: string, i: number) => (
                <span key={i} style={{ padding: '4px 12px', background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: '20px', fontSize: '13px', color: '#8DB4A0' }}>
                  #{h.replace(/^#/, '')}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Image prompt */}
        {item.image_prompt && (
          <div style={section}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Image prompt</div>
            <p style={{ fontSize: '13px', color: '#666', lineHeight: '1.6', margin: 0 }}>{item.image_prompt}</p>
          </div>
        )}

        {/* Revision notes */}
        {item.revision_notes && (
          <div style={{ ...section, borderColor: '#e8746122' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#e87461', textTransform: 'uppercase', marginBottom: '12px' }}>Revision notes</div>
            <p style={{ fontSize: '13px', color: '#888', margin: 0 }}>{item.revision_notes}</p>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap' }}>
          {item.status !== 'approved' && item.status !== 'published' && (
            <button onClick={() => updateStatus('approved')} disabled={saving} style={{
              flex: 1, padding: '14px', background: '#8DB4A0', color: '#0f0f0f',
              border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Approve
            </button>
          )}
          {item.status !== 'revision_requested' && item.status !== 'published' && (
            <button onClick={() => setShowRevision(!showRevision)} style={{
              flex: 1, padding: '14px', background: 'transparent', color: '#e87461',
              border: '1px solid #e8746133', borderRadius: '8px', fontSize: '14px',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Request revision
            </button>
          )}
          {item.status === 'approved' && (
            <button onClick={() => updateStatus('published')} disabled={saving} style={{
              flex: 1, padding: '14px', background: '#1a1a1a', color: '#8DB4A0',
              border: '1px solid #8DB4A033', borderRadius: '8px', fontSize: '14px',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Mark as published
            </button>
          )}
        </div>

        {/* Revision input */}
        {showRevision && (
          <div style={{ ...section, marginTop: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Revision note</div>
            <textarea value={revisionNote} onChange={e => setRevisionNote(e.target.value)}
              placeholder="Describe what needs to change..."
              style={{ ...input, minHeight: '80px', resize: 'vertical', marginBottom: '12px' }} />
            <button onClick={submitRevision} disabled={saving || !revisionNote.trim()} style={{
              padding: '10px 24px', background: '#e87461', color: '#fff',
              border: 'none', borderRadius: '8px', fontSize: '14px', cursor: 'pointer',
            }}>
              Submit
            </button>
          </div>
        )}

      </div>
    </div>
  )
}