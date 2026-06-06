'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'

const STATUS_COLORS: Record<string, string> = {
  in_review: '#5E4B3B',
  approved: '#2D4530',
  client_review: '#6B7B84',
  revision_requested: '#9b3b2f',
  published: '#2D4530',
  rejected: '#6B7B84',
  generated: '#6B7B84',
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
    width: '100%', padding: '12px', background: '#F5F2EB',
    border: '1px solid #CEC8B5', borderRadius: '8px',
    color: '#3C3C3C', fontSize: '14px', boxSizing: 'border-box' as const, outline: 'none',
  }

  const section = {
    background: '#ffffff', border: '1px solid #CEC8B5',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  const chip = (active: boolean) => ({
    padding: '6px 14px', borderRadius: '6px',
    border: `1px solid ${active ? '#2D4530' : '#CEC8B5'}`,
    background: active ? '#2D453022' : '#F5F2EB',
    color: active ? '#2D4530' : '#6B7B84',
    cursor: 'pointer' as const, fontSize: '12px',
  })

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#6B7B84', fontSize: '14px' }}>Loading...</div>
    </div>
  )

  if (!item) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#6B7B84', fontSize: '14px' }}>Content not found</div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C' }}>

      {/* Header */}
      <div style={{
        borderBottom: '1px solid #CEC8B5', padding: '20px 40px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, background: '#F5F2EB', zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${item.client_id}`} style={{ color: '#6B7B84', fontSize: '14px', textDecoration: 'none' }}>← Back</a>
          <span style={{ color: '#CEC8B5' }}>/</span>
          <span style={{ fontSize: '14px', color: '#5E4B3B', textTransform: 'capitalize' }}>{item.platform} {item.content_type}</span>
          <span style={{
            fontSize: '11px', padding: '3px 10px', borderRadius: '4px',
            background: `${STATUS_COLORS[item.status]}22`,
            color: STATUS_COLORS[item.status],
            border: `1px solid ${STATUS_COLORS[item.status]}44`,
          }}>{item.status.replace('_', ' ')}</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#2D4530' }}>✓ {success}</span>}
          {error && <span style={{ fontSize: '13px', color: '#9b3b2f' }}>{error}</span>}
        </div>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Meta tags */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {[item.platform, item.content_type, item.pillar].filter(Boolean).map((tag, i) => (
            <span key={i} style={{ fontSize: '12px', padding: '4px 12px', background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#6B7B84', textTransform: 'capitalize' }}>
              {tag}
            </span>
          ))}
          {item.model_used && (
            <span style={{ fontSize: '12px', padding: '4px 12px', background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#6B7B84' }}>
              {item.model_used}
            </span>
          )}
        </div>

        {/* Image */}
        <div style={section}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' }}>Image</div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button onClick={() => setImageQuality('schnell')} style={chip(imageQuality === 'schnell')}>
                Schnell ~€0.003
              </button>
              <button onClick={() => setImageQuality('pro')} style={chip(imageQuality === 'pro')}>
                Pro ~€0.05
              </button>
              <button onClick={handleGenerateImage} disabled={generatingImage || !item.image_prompt} style={{
                padding: '6px 16px', background: generatingImage ? '#E1DBC9' : '#3C3C3C',
                color: generatingImage ? '#6B7B84' : '#F5F2EB', border: 'none',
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
              height: '200px', background: '#F5F2EB', borderRadius: '8px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '1px dashed #CEC8B5',
            }}>
              <span style={{ fontSize: '13px', color: '#6B7B84' }}>
                {generatingImage ? 'Generating image...' : 'No image yet — click Generate image'}
              </span>
            </div>
          )}
        </div>

        {/* Caption */}
        <div style={section}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' }}>Caption</div>
            <button onClick={() => setEditing(!editing)} style={{
              background: 'none', border: '1px solid #CEC8B5', borderRadius: '6px',
              color: '#6B7B84', fontSize: '12px', padding: '4px 12px', cursor: 'pointer',
            }}>
              {editing ? 'Cancel' : 'Edit'}
            </button>
          </div>
          {editing ? (
            <div>
              <textarea value={caption} onChange={e => setCaption(e.target.value)}
                style={{ ...input, minHeight: '140px', resize: 'vertical', lineHeight: '1.6', marginBottom: '12px' }} />
              <button onClick={saveCaption} disabled={saving} style={{
                padding: '10px 24px', background: '#3C3C3C', color: '#F5F2EB',
                border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600', cursor: 'pointer',
              }}>Save</button>
            </div>
          ) : (
            <p style={{ fontSize: '14px', color: '#6B7B84', lineHeight: '1.7', whiteSpace: 'pre-wrap', margin: 0 }}>
              {item.caption}
            </p>
          )}
        </div>

        {/* Hashtags */}
        {item.hashtags?.length > 0 && (
          <div style={section}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '12px' }}>Hashtags</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {item.hashtags.map((h: string, i: number) => (
                <span key={i} style={{ padding: '4px 12px', background: '#E1DBC9', border: '1px solid #CEC8B5', borderRadius: '20px', fontSize: '13px', color: '#2D4530' }}>
                  #{h.replace(/^#/, '')}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Image prompt */}
        {item.image_prompt && (
          <div style={section}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '12px' }}>Image prompt</div>
            <p style={{ fontSize: '13px', color: '#6B7B84', lineHeight: '1.6', margin: 0 }}>{item.image_prompt}</p>
          </div>
        )}

        {/* Revision notes */}
        {item.revision_notes && (
          <div style={{ ...section, borderColor: '#9b3b2f22' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#9b3b2f', textTransform: 'uppercase', marginBottom: '12px' }}>Revision notes</div>
            <p style={{ fontSize: '13px', color: '#5E4B3B', margin: 0 }}>{item.revision_notes}</p>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap' }}>
          {item.status !== 'approved' && item.status !== 'published' && (
            <button onClick={() => updateStatus('approved')} disabled={saving} style={{
              flex: 1, padding: '14px', background: '#2D4530', color: '#F5F2EB',
              border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Approve
            </button>
          )}
          {item.status !== 'revision_requested' && item.status !== 'published' && (
            <button onClick={() => setShowRevision(!showRevision)} style={{
              flex: 1, padding: '14px', background: 'transparent', color: '#9b3b2f',
              border: '1px solid #9b3b2f33', borderRadius: '8px', fontSize: '14px',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Request revision
            </button>
          )}
          {item.status === 'approved' && (
            <button onClick={() => updateStatus('published')} disabled={saving} style={{
              flex: 1, padding: '14px', background: '#E1DBC9', color: '#2D4530',
              border: '1px solid #2D453033', borderRadius: '8px', fontSize: '14px',
              cursor: 'pointer', minWidth: '140px',
            }}>
              Mark as published
            </button>
          )}
        </div>

        {/* Revision input */}
        {showRevision && (
          <div style={{ ...section, marginTop: '16px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '12px' }}>Revision note</div>
            <textarea value={revisionNote} onChange={e => setRevisionNote(e.target.value)}
              placeholder="Describe what needs to change..."
              style={{ ...input, minHeight: '80px', resize: 'vertical', marginBottom: '12px' }} />
            <button onClick={submitRevision} disabled={saving || !revisionNote.trim()} style={{
              padding: '10px 24px', background: '#9b3b2f', color: '#fff',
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