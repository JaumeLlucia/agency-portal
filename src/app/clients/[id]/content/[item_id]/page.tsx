'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  pending_generation: 'Pending…',
  generating: 'Generating…',
  in_review: 'Needs review',
  client_review: 'Sent to client',
  approved: 'Approved',
  published: 'Published',
  revision_requested: 'Revision requested',
  failed: 'Failed',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#6B7B84',
  scheduled: '#6B7B84',
  pending_generation: '#2D4530',
  generating: '#2D4530',
  in_review: '#5E4B3B',
  client_review: '#6B7B84',
  approved: '#2D4530',
  published: '#2D4530',
  revision_requested: '#9b3b2f',
  failed: '#9b3b2f',
}

const PLATFORM_ICONS: Record<string, string> = {
  instagram: '◈',
  linkedin: '◆',
  tiktok: '◉',
  facebook: '◧',
}

const VOICES = [
  { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George — confident, neutral' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni — warm, friendly' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella — smooth, expressive' },
  { id: 'VR6AewLTigWG4xSOukaG', name: 'Arnold — deep, authoritative' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam — clear, professional' },
  { id: 'XB0fDUnXU5powFXDhCwa', name: 'Charlotte — elegant, engaging' },
]

const TONES = [
  { id: 'energetic',     label: 'Energetic',     desc: 'High-energy, food/lifestyle/events' },
  { id: 'warm',          label: 'Warm',          desc: 'Storytelling, hospitality, founder' },
  { id: 'intimate',      label: 'Intimate',      desc: 'Close, near-whisper. Wellness, beauty, luxury' },
  { id: 'authoritative', label: 'Authoritative', desc: 'Expert-led, B2B, professional services' },
] as const

type ToneId = typeof TONES[number]['id']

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
  const [awaitingCarouselImages, setAwaitingCarouselImages] = useState(false)

  // Voiceover state
  const [voiceoverText, setVoiceoverText] = useState('')
  const [selectedVoice, setSelectedVoice] = useState('JBFqnCBsd6RMkjVDRZzb')
  const [selectedTone, setSelectedTone] = useState<ToneId>('energetic')
  const [generatingVoiceover, setGeneratingVoiceover] = useState(false)
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)
  const audioInputRef = useRef<HTMLInputElement>(null)

  // Reel-specific state (Seedance 2.0 pipeline)
  const [regeneratingReel, setRegeneratingReel] = useState(false)
  const [showMasterPrompt, setShowMasterPrompt] = useState(false)
  const [showVoiceoverPanel, setShowVoiceoverPanel] = useState(false)
  const [addingVoiceover, setAddingVoiceover] = useState(false)


  // Poll the DB while a reel is generating (status = generating).
  // reel-complete webhook flips status to in_review and sets video_url — this
  // effect picks it up so the operator sees the finished reel without reloading.
  useEffect(() => {
    if (!item) return
    const isGenerating = item.status === 'generating' && (item.content_type === 'reel' || item.content_type === 'video')
    if (!isGenerating) return

    let attempts = 0
    const interval = setInterval(async () => {
      attempts++
      if (attempts > 60) { clearInterval(interval); return } // 5-minute cap
      try {
        const res  = await fetch(`/api/content/items/${itemId}`)
        const data = await res.json()
        if (!data.item) return
        if (data.item.status !== 'generating') {
          setItem(data.item)
          if (data.item.video_url) setVoiceoverUrl(data.item.voiceover_url || null)
          clearInterval(interval)
        }
      } catch { /* non-critical */ }
    }, 5000)
    return () => clearInterval(interval)
  }, [item?.status, item?.content_type, itemId])

  // Poll the DB for carousel slide images after background generation starts.
  // The after() task in generate-carousel writes image_url values asynchronously —
  // this effect keeps the UI in sync without requiring a manual page refresh.
  useEffect(() => {
    if (!awaitingCarouselImages) return
    let attempts = 0
    const interval = setInterval(async () => {
      attempts++
      if (attempts > 30) { // 5-minute cap (30 × 10s)
        setAwaitingCarouselImages(false)
        return
      }
      try {
        const res = await fetch(`/api/content/items/${itemId}`)
        const data = await res.json()
        if (!data.item) return
        const freshMeta = typeof data.item.metadata === 'string'
          ? JSON.parse(data.item.metadata || '{}')
          : (data.item.metadata || {})
        const freshSlides: any[] = freshMeta.slides || []
        const allDone = freshSlides.length > 0 && freshSlides.every((s: any) => s.image_url)
        // Merge: take the freshest image_url for each slide, keep new text structure
        setItem((prev: any) => {
          const prevMeta = typeof prev.metadata === 'string'
            ? JSON.parse(prev.metadata || '{}')
            : (prev.metadata || {})
          const prevSlides: any[] = prevMeta.slides || []
          const merged = freshSlides.map((s: any, i: number) => ({
            ...prevSlides[i],
            ...s,
            image_url: s.image_url || prevSlides[i]?.image_url || null,
          }))
          return {
            ...prev,
            image_url: data.item.image_url || prev.image_url,
            metadata: { ...prevMeta, slides: merged },
          }
        })
        if (allDone) setAwaitingCarouselImages(false)
      } catch { /* non-critical — keep polling */ }
    }, 10000)
    return () => clearInterval(interval)
  }, [awaitingCarouselImages, itemId])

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

        // Seed voiceover text — reel_director output takes priority, fall back to legacy shots
        const reelDirectorVoiceover = meta.reel_director?.voiceover_script || ''
        const legacyShotsVoiceover = Array.isArray(meta.shots)
          ? meta.shots
              .filter((s: any) => s.spoken_line && String(s.spoken_line).trim())
              .map((s: any) => String(s.spoken_line).trim())
              .join('\n\n')
          : ''
        setVoiceoverText(reelDirectorVoiceover || legacyShotsVoiceover || meta.voiceover || '')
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
    // Save any inline edits first
    await patch({ caption: caption.trim(), hashtags: hashtagList })
    const res = await fetch(`/api/content/items/${itemId}/forward-to-client`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      setItem((prev: any) => ({ ...prev, status: 'client_review' }))
      setSuccess('Sent to client ✓')
    } else {
      setError(data.error || 'Failed to send to client')
    }
    setSaving(false)
  }

  // Skip client review — approve directly and schedule
  async function approveDirectly() {
    setSaving(true)
    setError('')
    await patch({ caption: caption.trim(), hashtags: hashtagList })
    const res = await fetch(`/api/content/items/${itemId}/finalize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      setItem((prev: any) => ({ ...prev, status: 'approved', publish_path: 'operator_direct' }))
      setSuccess('Approved & scheduled ✓')
    } else {
      setError(data.error || 'Approve failed')
    }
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
    if (!confirm('Discard this content? It will be hidden from queues but kept for audit.')) return
    setDiscarding(true)
    const res = await fetch(`/api/content/items/${itemId}/discard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: revisionNotes?.trim() || '' }),
    })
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

    // Combine the original brief with revision feedback so the AI has full context.
    // Replacing the brief with just the notes loses the original topic/direction.
    const combinedDirection = withNotes && revisionNotes.trim()
      ? [item.direction?.trim(), `Revision feedback: ${revisionNotes.trim()}`]
          .filter(Boolean).join('\n\n')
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
          // Send the original brief separately from revision notes — the endpoint
          // builds a dedicated REVISION INSTRUCTIONS block from revision_notes and
          // injects it into the user prompt. Combining them here causes Claude to
          // see the feedback twice (in the creative brief AND the revision block),
          // which leads it to add preamble/comments that break JSON parsing.
          direction: item.direction,
          pillar: item.pillar,
          ...(withNotes && revisionNotes.trim() ? { revision_notes: revisionNotes.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setCaption(data.caption || '')
        setHashtagList(Array.isArray(data.hashtags) ? data.hashtags : [])
        // The API returns slide text structure immediately but no image_url yet —
        // images are generated in the background via after(). We preserve the
        // old cover image and start a polling loop to pick up images as they land.
        setItem((prev: any) => {
          const prevMeta = typeof prev.metadata === 'string'
            ? JSON.parse(prev.metadata || '{}')
            : (prev.metadata || {})
          const slidesWithoutImages = (data.slides || []).map((s: any) => ({
            ...s,
            image_url: null,
          }))
          return {
            ...prev,
            image_url: prev.image_url, // keep old cover until new one lands
            status: 'in_review',
            direction: combinedDirection,
            metadata: {
              visual_series_anchor: data.visual_series_anchor,
              slides: slidesWithoutImages,
            },
          }
        })
        setAwaitingCarouselImages(true)
        if (withNotes) {
          setRevisionNotes('')
          setSuccess('Carousel regenerated — images generating in background ✓')
          setTimeout(() => setSuccess(''), 5000)
        }
      } else {
        setError(data.error || 'Carousel regeneration failed')
      }
      setSaving(false)
      return
    }

    // ── Reel / Video: Reel Director (Opus 4.7) + Seedance 2.0 ─────────────────
    const isReel = item.content_type === 'reel' || item.content_type === 'video'
    if (isReel) {
      setRegeneratingReel(true)
      try {
        const res = await fetch('/api/content/generate-reel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: clientId,
            item_id: itemId,
            ...(withNotes && revisionNotes.trim() ? { revision_notes: revisionNotes.trim() } : {}),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || 'Reel regeneration failed')
          setRegeneratingReel(false)
          setSaving(false)
          return
        }
        setCaption(data.caption || '')
        setHashtagList(Array.isArray(data.hashtags) ? data.hashtags : [])
        setVoiceoverUrl(null) // old audio is stale — new reel has baked audio
        setItem((prev: any) => ({ ...prev, status: 'generating' }))
        if (withNotes) { setRevisionNotes(''); setSuccess('Reel queued — Seedance generating (2–5 min) ✓') }
        else setSuccess('Reel re-queued with Seedance ✓')
        setTimeout(() => setSuccess(''), 5000)
      } catch (err: any) {
        setError(err.message || 'Reel regeneration failed')
      }
      setRegeneratingReel(false)
      setSaving(false)
      return
    }

    // ── Post / Story: regenerate caption + image_prompt via generic endpoint ─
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
        ...(withNotes && revisionNotes.trim() ? { revision_notes: revisionNotes.trim() } : {}),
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
            client_tier: client?.tier || 'growth',
            reference_image_ids: data.reference_image_ids || [],
            // Pass revision notes so generate-image can detect text overlay intent
            // even when Claude rephrases it differently in the image_prompt
            ...(withNotes && revisionNotes.trim() ? { revision_notes: revisionNotes.trim() } : {}),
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
    if (!voiceoverText.trim()) {
      setError('No voiceover text. Regenerate the script first.')
      return
    }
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
          tone: selectedTone,
        }),
      })
      const data = await res.json()
      if (res.ok && data.voiceover_url) {
        setVoiceoverUrl(data.voiceover_url)
        // Show what was actually sent to ElevenLabs (after cleaning) so the operator
        // can confirm stage directions were stripped
        if (data.voiceover_text && data.voiceover_text !== voiceoverText) {
          setVoiceoverText(data.voiceover_text)
        }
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

  async function addReelVoiceover() {
    if (!voiceoverText.trim()) {
      setError('Enter voiceover script first')
      return
    }
    setAddingVoiceover(true)
    setError('')
    try {
      const res = await fetch('/api/content/generate-reel/add-voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-secret': '' },
        body: JSON.stringify({
          item_id: itemId,
          voiceover_script: voiceoverText.trim(),
          tone: selectedTone,
          voice_id: selectedVoice,
        }),
      })
      const data = await res.json()
      if (res.ok && data.video_url) {
        setItem((prev: any) => ({ ...prev, video_url: data.video_url }))
        setVoiceoverUrl(data.voiceover_url || null)
        setShowVoiceoverPanel(false)
        setSuccess('Voiceover mixed into reel ✓')
        setTimeout(() => setSuccess(''), 4000)
      } else {
        setError(data.error || 'Voiceover mix failed')
      }
    } catch (err: any) {
      setError(err.message || 'Voiceover mix failed')
    }
    setAddingVoiceover(false)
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
    width: '100%', padding: '10px 12px', background: '#F5F2EB',
    border: '1px solid #CEC8B5', borderRadius: '8px', color: '#3C3C3C',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
    fontFamily: 'system-ui, sans-serif',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#6B7B84' }}>Loading...</span>
    </div>
  )

  if (loadError || !item) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
      <span style={{ color: '#6B7B84', fontSize: '14px' }}>{loadError || 'Content item not found'}</span>
      <a href={`/clients/${clientId}`} style={{ color: '#6B7B84', fontSize: '13px' }}>← Back to client</a>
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
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #CEC8B5', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${clientId}`} style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>← {client?.name || 'Client'}</a>
          <span style={{ color: '#CEC8B5' }}>|</span>
          <span style={{ fontSize: '11px', textTransform: 'capitalize' as const }}>
            {PLATFORM_ICONS[item.platform] || '○'} {item.platform} · {item.content_type}
          </span>
          <span style={{
            fontSize: '10px', padding: '2px 8px', borderRadius: '3px',
            background: `${STATUS_COLORS[item.status] || '#6B7B84'}22`,
            color: STATUS_COLORS[item.status] || '#6B7B84',
            border: `1px solid ${STATUS_COLORS[item.status] || '#6B7B84'}44`,
          }}>
            {STATUS_LABELS[item.status] || item.status}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#2D4530' }}>{success}</span>}
          {!isPublished && (
            <button onClick={saveEdits} disabled={saving} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '13px', cursor: 'pointer' }}>
              {saving ? 'Saving...' : 'Save'}
            </button>
          )}
          {canPublish && (
            <button onClick={publishNow} disabled={publishing} style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #2D4530', borderRadius: '8px', color: '#2D4530', fontSize: '13px', cursor: 'pointer' }}>
              {publishing ? 'Publishing...' : '→ Publish now'}
            </button>
          )}
          {item.status === 'in_review' && (
            <>
              <button onClick={sendToClient} disabled={saving} style={{ padding: '8px 16px', background: '#3C3C3C', border: 'none', borderRadius: '8px', color: '#F5F2EB', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}>
                Send to client →
              </button>
              <button onClick={approveDirectly} disabled={saving} style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}
                title="Approve directly without client review">
                Approve directly
              </button>
            </>
          )}
          {(item.status === 'in_review' || item.status === 'revision_requested') && (
            <button onClick={() => regenerate(true)} disabled={saving || !revisionNotes.trim()} style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #2D453044', borderRadius: '8px', color: '#2D4530', fontSize: '12px', cursor: 'pointer', opacity: !revisionNotes.trim() ? 0.5 : 1 }}
              title={!revisionNotes.trim() ? 'Add revision notes below to regenerate' : 'Regenerate content with your feedback'}>
              🔄 Regenerate with feedback
            </button>
          )}
          {item.status === 'client_review' && (
            <span style={{ fontSize: '13px', color: '#6B7B84' }}>Sent to client ✓</span>
          )}
          {isApproved && (
            <span style={{ fontSize: '13px', color: '#2D4530' }}>✓ Approved</span>
          )}
          {!isPublished && (
            <button onClick={discard} disabled={discarding} style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', color: '#9b3b2f', fontSize: '13px', cursor: 'pointer' }}>
              {discarding ? 'Discarding...' : '✕ Discard'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', padding: '12px 16px', fontSize: '14px', color: '#9b3b2f' }}>
            {error}
          </div>
        </div>
      )}

      {item.status === 'generating' && isReel && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#E1DBC9', border: '1px solid #2D453044', borderRadius: '8px', padding: '16px', fontSize: '14px', color: '#2D4530', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '18px' }}>⚙</span>
            <div>
              <div style={{ fontWeight: '500', marginBottom: '4px' }}>Seedance generating your reel…</div>
              <p style={{ margin: 0, fontSize: '12px', color: '#6B7B84', lineHeight: '1.5' }}>
                Seedance 2.0 is rendering a 15-second reel with music baked in. Usually takes 2–5 minutes.
                This page refreshes automatically when the video is ready.
              </p>
            </div>
          </div>
        </div>
      )}

      {item.status === 'draft' && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#E1DBC9', border: '1px solid #2D453044', borderRadius: '8px', padding: '16px', fontSize: '14px', color: '#2D4530' }}>
            <div style={{ fontWeight: '500', marginBottom: '8px' }}>This item hasn't been generated yet</div>
            <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#5E4B3B', lineHeight: '1.6' }}>
              To generate content (caption, image, hashtags), you need to approve this item from the calendar view. This keeps the topic planning review separate from content generation.
            </p>
            <a href={`/clients/${clientId}/calendar`} style={{ display: 'inline-block', padding: '8px 16px', background: '#2D4530', border: 'none', borderRadius: '6px', color: '#F5F2EB', fontSize: '13px', fontWeight: '500', textDecoration: 'none', cursor: 'pointer' }}>
              Go to calendar →
            </a>
          </div>
        </div>
      )}

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px', display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '32px' }}>

        {/* Left — Preview */}
        <div>
          <div style={{ position: 'relative' as const }}>
            {/* Reel: video player (with cover thumbnail fallback) */}
            {isReel && item.video_url ? (
              <video
                src={item.video_url}
                controls
                poster={item.image_url || undefined}
                style={{ width: '100%', borderRadius: '12px', border: '1px solid #CEC8B5', display: 'block', background: '#ffffff' }}
              />
            ) : isReel && item.status === 'generating' ? (
              <div style={{ width: '100%', aspectRatio: '9/16', background: '#ffffff', border: '1px dashed #CEC8B5', borderRadius: '12px', display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <span style={{ fontSize: '20px', color: '#6B7B84' }}>⚙</span>
                <span style={{ fontSize: '12px', color: '#6B7B84' }}>Seedance rendering…</span>
              </div>
            ) : isReel ? (
              <div style={{ width: '100%', aspectRatio: '9/16', background: '#ffffff', border: '1px dashed #CEC8B5', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {item.image_url ? (
                  <img src={item.image_url} alt="cover" style={{ width: '100%', height: '100%', objectFit: 'cover' as const, borderRadius: '12px' }} />
                ) : (
                  <span style={{ fontSize: '13px', color: '#6B7B84' }}>No reel generated yet</span>
                )}
              </div>
            ) : item.image_url ? (
              <img src={item.image_url} alt="" style={{ width: '100%', borderRadius: '12px', border: '1px solid #CEC8B5', display: 'block', opacity: generatingImage ? 0.4 : 1, transition: 'opacity 0.3s' }} />
            ) : (
              <div style={{ width: '100%', aspectRatio: '1', background: '#ffffff', border: '1px dashed #CEC8B5', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '13px', color: '#6B7B84' }}>No image generated</span>
              </div>
            )}
            {generatingImage && !isReel && (
              <div style={{
                position: 'absolute' as const, inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: '12px', background: '#F5F2EB88',
              }}>
                <span style={{ fontSize: '13px', color: '#2D4530' }}>Generating image...</span>
              </div>
            )}
          </div>

          {!isReel && item.image_prompt && (
            <div style={{ marginTop: '12px', padding: '12px', background: '#F5F2EB', borderRadius: '8px', border: '1px solid #E1DBC9' }}>
              <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#6B7B84', marginBottom: '6px' }}>IMAGE PROMPT</div>
              <p style={{ fontSize: '12px', color: '#6B7B84', margin: 0, lineHeight: 1.5 }}>{item.image_prompt}</p>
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
              <div key={label} style={{ background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '8px', padding: '10px 12px' }}>
                <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', marginBottom: '3px' }}>{label.toUpperCase()}</div>
                <div style={{ fontSize: '13px', color: '#5E4B3B', textTransform: 'capitalize' as const }}>{value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right — Edit */}
        <div>
          {/* Caption */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Caption</span>
              <span style={{ color: '#6B7B84', letterSpacing: 0, textTransform: 'none' as const }}>{caption.length}/2200</span>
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
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
              Hashtags
            </div>
            <div style={{
              display: 'flex', flexWrap: 'wrap' as const, gap: '6px', alignItems: 'center',
              padding: '8px 10px', background: '#F5F2EB', border: '1px solid #CEC8B5',
              borderRadius: '8px', minHeight: '42px',
              opacity: isPublished ? 0.6 : 1,
            }}>
              {hashtagList.map(tag => (
                <span key={tag} style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  padding: '4px 10px', background: '#E1DBC9', border: '1px solid #CEC8B5',
                  borderRadius: '20px', fontSize: '12px', color: '#5E4B3B',
                }}>
                  #{tag}
                  {!isPublished && (
                    <button
                      onClick={() => removeHashtag(tag)}
                      style={{ background: 'transparent', border: 'none', color: '#6B7B84', cursor: 'pointer', fontSize: '11px', padding: '0', lineHeight: 1 }}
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
                    color: '#3C3C3C', fontSize: '12px', minWidth: '80px', flex: 1,
                    fontFamily: 'system-ui, sans-serif',
                  }}
                />
              )}
            </div>
          </div>

          {/* Schedule */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '8px' }}>Schedule</div>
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
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '12px' }}>
                Carousel Slides
              </div>

              {metadata.visual_series_anchor && (
                <div style={{ background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#2D4530', textTransform: 'uppercase' as const, marginBottom: '6px' }}>Visual Series</div>
                  <p style={{ fontSize: '12px', color: '#2D4530', margin: 0, fontStyle: 'italic' as const, lineHeight: 1.5 }}>{metadata.visual_series_anchor}</p>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {slides.map((slide: any, idx: number) => (
                  <div key={idx} style={{ background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '10px', padding: '12px', position: 'relative' as const }}>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', marginBottom: '8px' }}>SLIDE {idx + 1}</div>
                    {slide.headline && (
                      <div style={{ fontSize: '14px', fontWeight: 500, color: '#3C3C3C', marginBottom: '6px', lineHeight: 1.4 }}>{slide.headline}</div>
                    )}
                    {slide.body && (
                      <div style={{ fontSize: '13px', color: '#5E4B3B', marginBottom: '8px', lineHeight: 1.5 }}>{slide.body}</div>
                    )}
                    {slide.image_url ? (
                      <img src={slide.image_url} alt="" style={{ width: '100%', borderRadius: '6px', display: 'block' }} />
                    ) : awaitingCarouselImages ? (
                      <div style={{ aspectRatio: '1', background: '#E1DBC9', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: '11px', color: '#6B7B84' }}>generating...</span>
                      </div>
                    ) : slide.image_prompt ? (
                      <p style={{ fontSize: '11px', color: '#6B7B84', fontStyle: 'italic' as const, margin: 0, lineHeight: 1.4 }}>
                        {slide.image_prompt.slice(0, 80)}{slide.image_prompt.length > 80 ? '…' : ''}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reel Director output — collapsible debug section */}
          {isReel && metadata.reel_director?.master_prompt && (
            <div style={{ marginBottom: '20px' }}>
              <button
                onClick={() => setShowMasterPrompt(p => !p)}
                style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer', textAlign: 'left' as const }}
              >
                <span>Seedance master prompt {metadata.reel_director.picker_reason ? `· ${metadata.reel_director.picker_reason.slice(0, 60)}…` : ''}</span>
                <span>{showMasterPrompt ? '▲' : '▼'}</span>
              </button>
              {showMasterPrompt && (
                <div style={{ marginTop: '8px', padding: '12px', background: '#F5F2EB', border: '1px solid #E1DBC9', borderRadius: '8px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#6B7B84', marginBottom: '8px' }}>REEL DIRECTOR PROMPT (Seedance input)</div>
                  <pre style={{ fontSize: '11px', color: '#6B7B84', margin: 0, whiteSpace: 'pre-wrap' as const, lineHeight: 1.6 }}>
                    {metadata.reel_director.master_prompt}
                  </pre>
                  {metadata.reel_director.voiceover_script && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #CEC8B5' }}>
                      <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#2D4530', marginBottom: '4px' }}>VOICEOVER SCRIPT</div>
                      <p style={{ fontSize: '12px', color: '#2D4530', margin: 0, lineHeight: 1.6 }}>{metadata.reel_director.voiceover_script}</p>
                    </div>
                  )}
                  {metadata.reel_director.music_mood && (
                    <div style={{ marginTop: '8px' }}>
                      <span style={{ fontSize: '11px', color: '#6B7B84' }}>Music: {metadata.reel_director.music_mood}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Reel voiceover panel */}
          {isReel && item.video_url && !isPublished && (
            <div style={{ marginBottom: '20px' }}>
              {!showVoiceoverPanel ? (
                <button
                  onClick={() => setShowVoiceoverPanel(true)}
                  style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', color: '#2D4530', fontSize: '13px', cursor: 'pointer' }}
                >
                  + Add voiceover
                </button>
              ) : (
                <div style={{ background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '10px', padding: '16px' }}>
                  <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '12px' }}>Add voiceover</div>

                  <textarea
                    style={{ ...input, minHeight: '90px', resize: 'vertical' as const, marginBottom: '10px', fontSize: '13px', lineHeight: '1.7' }}
                    value={voiceoverText}
                    onChange={e => setVoiceoverText(e.target.value)}
                    placeholder="Voiceover script — edit or use the one from Reel Director above"
                  />

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' as const, marginBottom: '10px' }}>
                    {TONES.map(t => (
                      <button key={t.id} onClick={() => setSelectedTone(t.id)} title={t.desc}
                        style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', cursor: 'pointer', border: selectedTone === t.id ? '1px solid #2D4530' : '1px solid #CEC8B5', background: selectedTone === t.id ? '#E1DBC9' : 'transparent', color: selectedTone === t.id ? '#2D4530' : '#6B7B84' }}>
                        {t.label}
                      </button>
                    ))}
                    <select value={selectedVoice} onChange={e => setSelectedVoice(e.target.value)}
                      style={{ background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#5E4B3B', fontSize: '12px', padding: '4px 8px', outline: 'none', fontFamily: 'system-ui, sans-serif' }}>
                      {VOICES.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={addReelVoiceover}
                      disabled={addingVoiceover || !voiceoverText.trim()}
                      style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #2D4530', borderRadius: '8px', color: '#2D4530', fontSize: '13px', cursor: 'pointer', fontWeight: '500' }}
                    >
                      {addingVoiceover ? 'Mixing voiceover…' : '▶ Mix voiceover'}
                    </button>
                    <button onClick={() => setShowVoiceoverPanel(false)}
                      style={{ padding: '8px 14px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>
                      Cancel
                    </button>
                  </div>

                  {voiceoverUrl && (
                    <div style={{ marginTop: '12px' }}>
                      <div style={{ fontSize: '10px', color: '#2D4530', letterSpacing: '1px', marginBottom: '6px' }}>CURRENT VOICEOVER</div>
                      <audio controls src={voiceoverUrl} style={{ width: '100%', borderRadius: '4px' }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Revision notes */}
          {!isPublished && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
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
                  disabled={isReel ? (regeneratingReel || !revisionNotes.trim()) : (saving || generatingImage || !revisionNotes.trim())}
                  style={{ padding: '8px 16px', background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', color: '#2D4530', fontSize: '13px', cursor: 'pointer' }}
                >
                  {isReel
                    ? (regeneratingReel ? 'Submitting to Seedance...' : '↺ Regenerate reel with these notes')
                    : (saving && !generatingImage ? 'Regenerating caption...' : generatingImage ? 'Regenerating image...' : '↺ Regenerate with these notes')}
                </button>
                <button
                  onClick={requestRevision}
                  disabled={isReel ? (regeneratingReel || !revisionNotes.trim()) : (saving || generatingImage || !revisionNotes.trim())}
                  style={{ padding: '8px 16px', background: 'transparent', border: '1px solid #E1DBC9', borderRadius: '8px', color: '#9b3b2f', fontSize: '13px', cursor: 'pointer' }}
                >
                  Flag for revision
                </button>
              </div>
              <p style={{ fontSize: '11px', color: '#6B7B84', marginTop: '6px', marginBottom: 0 }}>
                {isReel
                  ? '"Regenerate reel" re-runs the Reel Director with your notes and queues a new Seedance render. "Flag" saves the note for manual follow-up.'
                  : '"Regenerate" rewrites caption and image using your notes as the new brief. "Flag" saves the note for manual follow-up without regenerating.'}
              </p>
            </div>
          )}

          {item.revision_notes && (
            <div style={{ marginBottom: '20px', padding: '12px 16px', background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px' }}>
              <div style={{ fontSize: '11px', color: '#6B7B84', marginBottom: '6px' }}>PREVIOUS NOTES</div>
              <p style={{ fontSize: '13px', color: '#5E4B3B', margin: 0 }}>{item.revision_notes}</p>
            </div>
          )}

          {!isPublished && (
            <button
              onClick={() => regenerate(false)}
              disabled={isReel ? regeneratingReel : (saving || generatingImage)}
              style={{ padding: '10px 20px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '13px', cursor: 'pointer' }}
            >
              {isReel
                ? (regeneratingReel ? 'Submitting to Seedance...' : '↺ Regenerate reel (same brief)')
                : (saving || generatingImage ? 'Regenerating...' : '↺ Regenerate (same brief)')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
