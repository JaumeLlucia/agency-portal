'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  pending_generation: 'Generating…',
  in_review: 'Needs review',
  client_review: 'Sent to client',
  approved: 'Approved',
  published: 'Published',
  revision_requested: 'Revision requested',
  failed: 'Failed',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#555',
  scheduled: '#8AA8D4',
  pending_generation: '#6B8A7A',
  in_review: '#C4956A',
  client_review: '#8AA8D4',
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

const VOICES = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (multilingual)' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni (multilingual)' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (multilingual)' },
  { id: 'VR6AewLTigWG4xSOukaG', name: 'Arnold (multilingual)' },
]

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
  const [discarding, setDiscarding] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [caption, setCaption] = useState('')
  const [hashtagList, setHashtagList] = useState<string[]>([])
  const [hashtagInput, setHashtagInput] = useState('')
  const [revisionNotes, setRevisionNotes] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [generatingImage, setGeneratingImage] = useState(false)

  // Voiceover state
  const [voiceoverText, setVoiceoverText] = useState('')
  const [selectedVoice, setSelectedVoice] = useState('JBFqnCBsd6RMkjVDRZzb')
  const [generatingVoiceover, setGeneratingVoiceover] = useState(false)
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)
  const audioInputRef = useRef<HTMLInputElement>(null)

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

        const loadedItem = iData.item
        setItem(loadedItem)
        setClient(cData.client || null)
        setCaption(loadedItem.caption || '')
        setHashtagList(Array.isArray(loadedItem.hashtags) ? loadedItem.hashtags : [])
        setScheduledAt(loadedItem.scheduled_at ? loadedItem.scheduled_at.slice(0, 16) : '')

        // Initialize voiceover state
        if (loadedItem.voiceover_url) setVoiceoverUrl(loadedItem.voiceover_url)

        const meta = typeof loadedItem.metadata === 'string'
          ? JSON.parse(loadedItem.metadata || '{}')
          : (loadedItem.metadata || {})
        setVoiceoverText(meta.script?.body || '')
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
      hashtags: hashtagList,
      scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    })
    if (!ok) setError('Save failed')
    else { setSuccess('Saved'); setTimeout(() => setSuccess(''), 2000) }
    setSaving(false)
  }

  // Operator quality-check pass: sends content to client for final review
  async function sendToClient() {
    setSaving(true)
    setError('')
    await patch({ caption: caption.trim(), hashtags: hashtagList })
    const ok = await patch({ status: 'client_review' })
    if (ok) setSuccess('Sent to client ✓')
    else setError('Failed to send to client')
    setSaving(false)
  }

  // Skip client review — approve directly and schedule (for use when client is not set up)
  async function approveDirectly() {
    setSaving(true)
    setError('')
    await patch({ caption: caption.trim(), hashtags: hashtagList })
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

    const publishEndpoints: Record<string, string> = {
      instagram: '/api/publish/instagram',
      linkedin: '/api/publish/linkedin',
      tiktok: '/api/publish/tiktok',
    }
    const endpoint = publishEndpoints[item.platform]
    if (!endpoint) {
      setError(`Publishing to ${item.platform} is not yet available`)
      setPublishing(false)
      return
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: itemId }),
    })
    const data = await res.json()

    if (res.ok) {
      setItem((prev: any) => ({ ...prev, status: 'published', published_at: new Date().toISOString() }))
      setSuccess('Published')
    } else {
      setError(data.error || 'Publish failed')
    }
    setPublishing(false)
  }

  async function discard() {
    if (!confirm('Discard this content permanently? This cannot be undone.')) return
    setDiscarding(true)
    const res = await fetch(`/api/content/items/${itemId}`, { method: 'DELETE' })
    if (res.ok) {
      window.location.href = `/clients/${clientId}`
    } else {
      setError('Discard failed')
      setDiscarding(false)
    }
  }

  async function regenerate(withNotes = false) {
    if (!item) return
    setSaving(true)
    setError('')

    const combinedDirection = withNotes && revisionNotes.trim()
      ? revisionNotes.trim()
      : item.direction

    const isCarousel = item.content_type === 'carousel'

    // ── Carousel: one endpoint handles structure + all slide images ────────
    if (isCarousel) {
      const res = await fetch('/api/content/generate-carousel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          item_id: itemId,
          platform: item.platform,
          direction: combinedDirection,
          pillar: item.pillar,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setCaption(data.caption || '')
        setHashtagList(Array.isArray(data.hashtags) ? data.hashtags : [])
        setItem((prev: any) => ({
          ...prev,
          image_url: data.slides?.[0]?.image_url || prev.image_url,
          status: 'in_review',
          direction: combinedDirection,
          metadata: {
            visual_series_anchor: data.visual_series_anchor,
            slides: data.slides,
          },
        }))
        if (withNotes) {
          setRevisionNotes('')
          setSuccess('Carousel regenerated with your feedback ✓')
          setTimeout(() => setSuccess(''), 3000)
        }
      } else {
        setError(data.error || 'Carousel regeneration failed')
      }
      setSaving(false)
      return
    }

    // ── Post / Story / Reel: Step 1 — regenerate caption + image_prompt ───
    const res = await fetch('/api/content/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: itemId,
        platform: item.platform,
        content_type: item.content_type,
        pillar: item.pillar,
        direction: combinedDirection,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Regeneration failed')
      setSaving(false)
      return
    }

    setCaption(data.caption || '')
    setHashtagList(Array.isArray(data.hashtags) ? data.hashtags : [])
    const newImagePrompt = data.image_prompt
    setItem((prev: any) => ({
      ...prev,
      image_prompt: newImagePrompt,
      status: 'in_review',
      direction: combinedDirection,
      metadata: data.script ? { ...(prev.metadata || {}), script: data.script } : prev.metadata,
    }))

    // ── Step 2 — regenerate the actual image with the new prompt ───────────
    if (newImagePrompt) {
      setGeneratingImage(true)
      try {
        const imgRes = await fetch('/api/content/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: clientId,
            item_id: itemId,
            prompt: newImagePrompt,
            platform: item.platform,
            content_type: item.content_type,
            quality: 'schnell',
          }),
        })
        const imgData = await imgRes.json()
        if (imgRes.ok && imgData.image_url) {
          setItem((prev: any) => ({ ...prev, image_url: imgData.image_url }))
        }
      } catch { /* image generation failed — caption already saved */ }
      setGeneratingImage(false)
    }

    if (withNotes) {
      setRevisionNotes('')
      setSuccess('Regenerated with your feedback ✓')
      setTimeout(() => setSuccess(''), 3000)
    }
    setSaving(false)
  }

  async function generateVoiceover() {
    setGeneratingVoiceover(true)
    setError('')
    try {
      const res = await fetch('/api/content/generate-voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          item_id: itemId,
          voiceover: voiceoverText,
          voice_id: selectedVoice,
        }),
      })
      const data = await res.json()
      if (res.ok && data.voiceover_url) {
        setVoiceoverUrl(data.voiceover_url)
        setSuccess('Voiceover generated ✓')
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(data.error || 'Voiceover generation failed')
      }
    } catch (e: any) {
      setError(e.message || 'Voiceover generation failed')
    } finally {
      setGeneratingVoiceover(false)
    }
  }

  async function handleAudioUpload(file: File) {
    setUploadingAudio(true)
    setError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('client_id', clientId)
      formData.append('item_id', itemId)
      const res = await fetch('/api/content/upload-audio', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (res.ok && data.voiceover_url) {
        setVoiceoverUrl(data.voiceover_url)
        setSuccess('Audio uploaded ✓')
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(data.error || 'Upload API not available')
      }
    } catch {
      setError('Upload API not available')
    } finally {
      setUploadingAudio(false)
    }
  }

  function addHashtag(raw: string) {
    const tag = raw.trim().replace(/^#+/, '').trim()
    if (!tag) return
    // Avoid duplicates
    if (!hashtagList.includes(tag)) {
      setHashtagList(prev => [...prev, tag])
    }
    setHashtagInput('')
  }

  function handleHashtagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addHashtag(hashtagInput)
    } else if (e.key === 'Backspace' && hashtagInput === '' && hashtagList.length > 0) {
      setHashtagList(prev => prev.slice(0, -1))
    }
  }

  function removeHashtag(tag: string) {
    setHashtagList(prev => prev.filter(h => h !== tag))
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
  const isApproved = item.status === 'approved'
  const canPublish = isApproved
  const isReel = item.content_type === 'reel' || item.content_type === 'video'

  // Parse metadata safely
  const metadata = typeof item.metadata === 'string'
    ? (() => { try { return JSON.parse(item.metadata) } catch { return {} } })()
    : (item.metadata || {})

  const slides: any[] = metadata.slides || []
  const script = metadata.script || null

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
            <>
              <button onClick={sendToClient} disabled={saving} style={{ padding: '8px 16px', background: '#f0ede6', border: 'none', borderRadius: '8px', color: '#0f0f0f', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}>
                Send to client →
              </button>
              <button onClick={approveDirectly} disabled={saving} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#666', fontSize: '12px', cursor: 'pointer' }}
                title="Approve directly without client review">
                Approve directly
              </button>
            </>
          )}
          {item.status === 'client_review' && (
            <span style={{ fontSize: '13px', color: '#8AA8D4' }}>Sent to client ✓</span>
          )}
          {isApproved && (
            <span style={{ fontSize: '13px', color: '#8DB4A0' }}>✓ Approved</span>
          )}
          {!isPublished && (
            <button onClick={discard} disabled={discarding} style={{ padding: '8px 16px', background: '#1a0a0a', border: '1px solid #4a2a2a', borderRadius: '8px', color: '#e87461', fontSize: '13px', cursor: 'pointer' }}>
              {discarding ? 'Discarding...' : '✕ Discard'}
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
          <div style={{ position: 'relative' as const }}>
            {item.image_url ? (
              <img src={item.image_url} alt="" style={{ width: '100%', borderRadius: '12px', border: '1px solid #1e1e1e', display: 'block', opacity: generatingImage ? 0.4 : 1, transition: 'opacity 0.3s' }} />
            ) : (
              <div style={{ width: '100%', aspectRatio: '1', background: '#141414', border: '1px dashed #2a2a2a', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '13px', color: '#333' }}>No image generated</span>
              </div>
            )}
            {generatingImage && (
              <div style={{
                position: 'absolute' as const, inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: '12px', background: '#0f0f0f88',
              }}>
                <span style={{ fontSize: '13px', color: '#8DB4A0' }}>Generating image...</span>
              </div>
            )}
          </div>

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
          {/* Caption */}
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

          {/* Hashtags chip UI */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
              Hashtags
            </div>
            <div style={{
              display: 'flex', flexWrap: 'wrap' as const, gap: '6px', alignItems: 'center',
              padding: '8px 10px', background: '#111', border: '1px solid #2a2a2a',
              borderRadius: '8px', minHeight: '42px',
              opacity: isPublished ? 0.6 : 1,
            }}>
              {hashtagList.map(tag => (
                <span key={tag} style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  padding: '4px 10px', background: '#1a1a1a', border: '1px solid #2a2a2a',
                  borderRadius: '20px', fontSize: '12px', color: '#888',
                }}>
                  #{tag}
                  {!isPublished && (
                    <button
                      onClick={() => removeHashtag(tag)}
                      style={{ background: 'transparent', border: 'none', color: '#555', cursor: 'pointer', fontSize: '11px', padding: '0', lineHeight: 1 }}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
              {!isPublished && (
                <input
                  value={hashtagInput}
                  onChange={e => setHashtagInput(e.target.value)}
                  onKeyDown={handleHashtagKeyDown}
                  onBlur={() => { if (hashtagInput.trim()) addHashtag(hashtagInput) }}
                  placeholder={hashtagList.length === 0 ? 'Type a tag and press Enter' : '+tag'}
                  style={{
                    background: 'transparent', border: 'none', outline: 'none',
                    color: '#f0ede6', fontSize: '12px', minWidth: '80px', flex: 1,
                    fontFamily: 'system-ui, sans-serif',
                  }}
                />
              )}
            </div>
          </div>

          {/* Schedule */}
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

          {/* Carousel slides */}
          {slides.length > 0 && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px' }}>
                Carousel Slides
              </div>

              {metadata.visual_series_anchor && (
                <div style={{ background: '#0a1a0a', border: '1px solid #1a3a1a', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#4a6a4a', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Visual Series</div>
                  <p style={{ fontSize: '12px', color: '#6a8a6a', margin: 0, fontStyle: 'italic' as const, lineHeight: 1.5 }}>{metadata.visual_series_anchor}</p>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {slides.map((slide: any, idx: number) => (
                  <div key={idx} style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '10px', padding: '12px', position: 'relative' as const }}>
                    <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', marginBottom: '8px' }}>SLIDE {idx + 1}</div>
                    {slide.headline && (
                      <div style={{ fontSize: '14px', fontWeight: 500, color: '#f0ede6', marginBottom: '6px', lineHeight: 1.4 }}>{slide.headline}</div>
                    )}
                    {slide.body && (
                      <div style={{ fontSize: '13px', color: '#888', marginBottom: '8px', lineHeight: 1.5 }}>{slide.body}</div>
                    )}
                    {slide.image_url ? (
                      <img src={slide.image_url} alt="" style={{ width: '100%', borderRadius: '6px', display: 'block' }} />
                    ) : slide.image_prompt ? (
                      <p style={{ fontSize: '11px', color: '#444', fontStyle: 'italic' as const, margin: 0, lineHeight: 1.4 }}>
                        {slide.image_prompt.slice(0, 80)}{slide.image_prompt.length > 80 ? '…' : ''}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reel script */}
          {isReel && script && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px' }}>Script</div>

              {script.hook && (
                <div style={{ background: '#1a1a2a', border: '1px solid #2a2a4a', borderRadius: '8px', padding: '12px', marginBottom: '8px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '1px', color: '#8AA8D4', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Hook</div>
                  <p style={{ fontSize: '13px', color: '#8AA8D4', margin: 0, lineHeight: 1.6 }}>{script.hook}</p>
                </div>
              )}

              {script.body && (
                <div style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '8px', padding: '12px', marginBottom: '8px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '1px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Body</div>
                  <p style={{ fontSize: '13px', color: '#d0cdc6', margin: 0, lineHeight: 1.6 }}>{script.body}</p>
                </div>
              )}

              {script.cta && (
                <div style={{ background: '#0a1a0a', border: '1px solid #2a3a2a', borderRadius: '8px', padding: '12px', marginBottom: '8px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '1px', color: '#8DB4A0', textTransform: 'uppercase' as const, marginBottom: '6px' }}>CTA</div>
                  <p style={{ fontSize: '13px', color: '#8DB4A0', margin: 0, lineHeight: 1.6 }}>{script.cta}</p>
                </div>
              )}

              {script.voiceover_notes && (
                <div style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '1px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Voiceover Notes</div>
                  <p style={{ fontSize: '13px', color: '#888', margin: 0, lineHeight: 1.6, fontStyle: 'italic' as const }}>{script.voiceover_notes}</p>
                </div>
              )}
            </div>
          )}

          {/* Voiceover section — only when script exists or voiceover already saved */}
          {isReel && (script || voiceoverUrl) && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px' }}>Voiceover</div>

              <textarea
                style={{ ...input, minHeight: '80px', resize: 'vertical' as const, marginBottom: '10px' }}
                value={voiceoverText}
                onChange={e => setVoiceoverText(e.target.value)}
                placeholder="Voiceover script text..."
                disabled={isPublished}
              />

              <div style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '12px', color: '#555' }}>Voice:</label>
                <select
                  value={selectedVoice}
                  onChange={e => setSelectedVoice(e.target.value)}
                  disabled={isPublished}
                  style={{
                    background: '#111', border: '1px solid #2a2a2a', borderRadius: '6px',
                    color: '#888', fontSize: '13px', padding: '6px 10px', outline: 'none',
                    fontFamily: 'system-ui, sans-serif',
                  }}
                >
                  {VOICES.map(v => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
                <button
                  onClick={generateVoiceover}
                  disabled={generatingVoiceover || !voiceoverText.trim() || isPublished}
                  style={{
                    padding: '8px 16px', background: '#1a2a1a', border: '1px solid #3a5a3a',
                    borderRadius: '8px', color: '#8DB4A0', fontSize: '13px', cursor: 'pointer',
                  }}
                >
                  {generatingVoiceover ? 'Generating...' : '▶ Generate voiceover'}
                </button>

                <button
                  onClick={() => audioInputRef.current?.click()}
                  disabled={uploadingAudio || isPublished}
                  style={{
                    padding: '8px 16px', background: 'transparent', border: '1px solid #2a2a2a',
                    borderRadius: '8px', color: '#666', fontSize: '13px', cursor: 'pointer',
                  }}
                >
                  {uploadingAudio ? 'Uploading...' : '↑ Upload audio manually'}
                </button>

                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) handleAudioUpload(file)
                    e.target.value = ''
                  }}
                />
              </div>

              {voiceoverUrl && (
                <audio
                  controls
                  src={voiceoverUrl}
                  style={{ width: '100%', marginTop: '12px' }}
                />
              )}
            </div>
          )}

          {/* Revision notes */}
          {!isPublished && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
                Revision feedback
              </div>
              <textarea
                style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
                value={revisionNotes}
                onChange={e => setRevisionNotes(e.target.value.slice(0, 1000))}
                placeholder="What needs to change — be specific. This becomes the new brief for regeneration."
              />
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' as const }}>
                <button
                  onClick={() => regenerate(true)}
                  disabled={saving || generatingImage || !revisionNotes.trim()}
                  style={{ padding: '8px 16px', background: '#0a1a0a', border: '1px solid #2a4a2a', borderRadius: '8px', color: '#8DB4A0', fontSize: '13px', cursor: 'pointer' }}
                >
                  {saving && !generatingImage ? 'Regenerating caption...' : generatingImage ? 'Regenerating image...' : '↺ Regenerate with these notes'}
                </button>
                <button
                  onClick={requestRevision}
                  disabled={saving || generatingImage || !revisionNotes.trim()}
                  style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #5a2a2a', borderRadius: '8px', color: '#e87461', fontSize: '13px', cursor: 'pointer' }}
                >
                  Flag for revision
                </button>
              </div>
              <p style={{ fontSize: '11px', color: '#444', marginTop: '6px', marginBottom: 0 }}>
                "Regenerate" rewrites caption and image using your notes as the new brief. "Flag" saves the note for manual follow-up without regenerating.
              </p>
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
              onClick={() => regenerate(false)}
              disabled={saving || generatingImage}
              style={{ padding: '10px 20px', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#555', fontSize: '13px', cursor: 'pointer' }}
            >
              {saving || generatingImage ? 'Regenerating...' : '↺ Regenerate (same brief)'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
