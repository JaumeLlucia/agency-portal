'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  pending_generation: 'Generating…',
  script_review: 'Script ready',
  pending_clips: 'Clips queued',
  clips_ready: 'Clips ready — assembling…',
  in_review: 'Needs review',
  client_review: 'Sent to client',
  approved: 'Approved',
  published: 'Published',
  revision_requested: 'Revision requested',
  assembling: 'Assembling video…',
  failed: 'Failed',
}

const STATUS_COLORS: Record<string, string> = {
  draft: '#555',
  scheduled: '#8AA8D4',
  pending_generation: '#6B8A7A',
  script_review: '#C4956A',
  pending_clips: '#8AA8D4',
  clips_ready: '#8AA8D4',
  in_review: '#C4956A',
  client_review: '#8AA8D4',
  approved: '#8DB4A0',
  published: '#8DB4A0',
  revision_requested: '#e87461',
  assembling: '#8AA8D4',
  failed: '#e87461',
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
  const [generatingScript, setGeneratingScript] = useState(false)
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)
  const audioInputRef = useRef<HTMLInputElement>(null)

  // Editable shot list — operator can edit spoken_line/visual_prompt/text_overlay before voiceover
  const [editableShots, setEditableShots] = useState<any[]>([])
  const [savingShots,   setSavingShots]   = useState(false)

  // Generation tier — controls model quality vs cost
  // 'production' = professional models (€6–10/reel), 'test' = cheap models (€0.50/reel)
  type GenerationTier = 'production' | 'test'
  const [generationTier, setGenerationTier] = useState<GenerationTier>('test')

  // Music + SFX state
  const [musicUrl,          setMusicUrl]          = useState<string | null>(null)
  const [generatingMusic,   setGeneratingMusic]   = useState(false)
  const [sfxUrls,           setSfxUrls]           = useState<string[]>([])
  const [generatingSfx,     setGeneratingSfx]     = useState(false)
  const [sfxDescription,    setSfxDescription]    = useState('')

  // Video clip pipeline state — for reels/videos that already have a script
  const [clipQueue,       setClipQueue]       = useState<any[]>([])
  const [clips,           setClips]           = useState<any[]>([])
  const [generatingClips, setGeneratingClips] = useState(false)
  const [pollingClips,    setPollingClips]    = useState(false)
  const [clipProgress,    setClipProgress]    = useState(0)
  const [assemblingVideo, setAssemblingVideo] = useState(false)
  const [regenShotOrder,  setRegenShotOrder]  = useState<number | null>(null)
  const [clipQuality,     setClipQuality]     = useState<'fast' | 'pro'>('fast')
  const [videoPurpose,    setVideoPurpose]    = useState<'broll' | 'spokesperson' | 'product_motion' | 'artistic'>('broll')


  // Poll the DB while video assembly is running (status = assembling or clips_ready).
  // When video-assembly-complete flips status to in_review and sets video_url,
  // this effect picks it up so the operator sees the finished video without reloading.
  useEffect(() => {
    if (!item) return
    const assemblyInProgress = item.status === 'assembling' || item.status === 'clips_ready'
    if (!assemblyInProgress) return

    let attempts = 0
    const interval = setInterval(async () => {
      attempts++
      if (attempts > 60) { clearInterval(interval); return } // 5-minute cap (60 × 5s)
      try {
        const res  = await fetch(`/api/content/items/${itemId}`)
        const data = await res.json()
        if (!data.item) return
        if (data.item.status === 'in_review' || data.item.status === 'approved' || data.item.video_url) {
          setItem(data.item)
          if (data.item.video_url) clearInterval(interval)
        }
      } catch { /* non-critical */ }
    }, 5000)
    return () => clearInterval(interval)
  }, [item?.status, itemId])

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

        // Derive voiceover from spoken_line fields — the only clean source for TTS.
        // meta.script.body is a production script (camera directions + timestamps),
        // not spoken lines, so we never use it here. meta.voiceover is set by
        // generate-script for old-format items that were re-scripted.
        //
        // Join with \n\n so eleven_v3 renders a real pause between shots — and
        // so trailing punctuation / inline [audio tags] / **emphasis** survive
        // the join intact. Single-space join used to flatten everything.
        const derivedFromShots = Array.isArray(meta.shots)
          ? meta.shots
              .filter((s: any) => s.spoken_line && String(s.spoken_line).trim())
              .map((s: any) => String(s.spoken_line).trim())
              .join('\n\n')
          : ''
        setVoiceoverText(derivedFromShots || meta.voiceover || '')

        // Seed selectedTone from voice_performance Claude picked during script
        // generation — falls back to 'energetic' if missing or invalid.
        const perf = meta.voice_performance
        if (perf && TONES.some(t => t.id === perf)) {
          setSelectedTone(perf as ToneId)
        }

        // Seed generation tier from DB (defaults to 'test' for safety)
        if (loadedItem.generation_tier === 'production') setGenerationTier('production')
        else setGenerationTier('test')

        // Seed editable shots from DB
        if (Array.isArray(meta.shots)) setEditableShots(meta.shots)

        // Hydrate clip pipeline state from assembly_manifest if this item
        // has already had clips submitted or completed.
        const manifest = typeof loadedItem.assembly_manifest === 'string'
          ? JSON.parse(loadedItem.assembly_manifest || '{}')
          : (loadedItem.assembly_manifest || {})
        if (Array.isArray(manifest.clips))      setClips(manifest.clips)
        // Only restore clip_queue if clips haven't completed yet — if clips are
        // already stored in the manifest, clip_queue should be empty so the
        // Assemble button is visible without re-polling.
        if (Array.isArray(manifest.clip_queue) && !Array.isArray(manifest.clips)) {
          setClipQueue(manifest.clip_queue)
        }
        if (manifest.quality === 'pro')         setClipQuality('pro')
        if (manifest.music_url)                 setMusicUrl(manifest.music_url)
        if (Array.isArray(manifest.sfx_urls))   setSfxUrls(manifest.sfx_urls)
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

    // ── Reel / Video: use generate-script which returns shots + spoken_lines ─
    // The generic /generate endpoint returns an old script.body format that
    // Claude inevitably pollutes with stage directions when sent to TTS.
    // generate-script enforces the spoken_line-per-shot schema and derives
    // a clean voiceover from those fields.
    const isReel = item.content_type === 'reel' || item.content_type === 'video'
    if (isReel) {
      const res = await fetch('/api/content/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          item_id: itemId,
          platform: item.platform,
          direction: combinedDirection,
          pillar: item.pillar,
          ...(withNotes && revisionNotes.trim() ? { revision_notes: revisionNotes.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Script regeneration failed')
        setSaving(false)
        return
      }

      setCaption(data.caption || '')
      setHashtagList(Array.isArray(data.hashtags) ? data.hashtags : [])
      // Derive voiceover directly from the fresh spoken_lines, joined with \n\n
      // so eleven_v3 renders real pauses between shots and audio-tag markup is
      // preserved.
      const freshVoiceover = (data.shots || [])
        .filter((s: any) => s.spoken_line?.trim())
        .map((s: any) => String(s.spoken_line).trim())
        .join('\n\n')
      setVoiceoverText(freshVoiceover || data.voiceover || '')
      setVoiceoverUrl(null) // old audio is stale
      if (Array.isArray(data.shots)) setEditableShots(data.shots)
      // Sync tone selector to whatever performance Claude picked for this reel
      if (data.voice_performance && TONES.some(t => t.id === data.voice_performance)) {
        setSelectedTone(data.voice_performance as ToneId)
      }
      setItem((prev: any) => ({
        ...prev,
        status: 'script_review',
        direction: combinedDirection,
        metadata: {
          voiceover:         freshVoiceover || data.voiceover,
          shots:             data.shots || [],
          voice_performance: data.voice_performance,
          voiceover_notes:   data.voiceover_notes,
        },
      }))

      // Generate cover thumbnail from cover_image_prompt
      if (data.cover_image_prompt) {
        setGeneratingImage(true)
        try {
          const imgRes = await fetch('/api/content/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: clientId,
              item_id: itemId,
              prompt: data.cover_image_prompt,
              platform: item.platform,
              content_type: item.content_type,
              client_tier: client?.tier || 'growth',
            }),
          })
          const imgData = await imgRes.json()
          if (imgRes.ok && imgData.image_url) {
            setItem((prev: any) => ({ ...prev, image_url: imgData.image_url }))
          }
        } catch { /* non-critical */ }
        setGeneratingImage(false)
      }

      if (withNotes) {
        setRevisionNotes('')
        setSuccess('Script regenerated — review voiceover text and generate audio ✓')
        setTimeout(() => setSuccess(''), 5000)
      }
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
          tier: generationTier,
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

  async function saveShots() {
    setSavingShots(true)
    setError('')
    // Re-derive voiceover text from the (now-edited) spoken lines.
    // Join with \n\n so ElevenLabs v3 renders a real pause between shots.
    const freshVoiceover = editableShots
      .filter((s: any) => s.spoken_line && String(s.spoken_line).trim())
      .map((s: any) => String(s.spoken_line).trim())
      .join('\n\n')
    const newMeta = {
      ...(typeof item.metadata === 'string'
        ? (() => { try { return JSON.parse(item.metadata) } catch { return {} } })()
        : (item.metadata || {})),
      shots: editableShots,
      voiceover: freshVoiceover,
    }
    const res = await fetch(`/api/content/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: newMeta }),
    })
    if (res.ok) {
      setVoiceoverText(freshVoiceover)
      setItem((prev: any) => ({ ...prev, metadata: newMeta }))
      setSuccess('Scenes saved ✓')
      setTimeout(() => setSuccess(''), 2500)
    } else {
      setError('Save failed')
    }
    setSavingShots(false)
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

  // ── Video clip generation — triggers Kling and polls for completion ───────
  async function generateClipsForItem() {
    if (!item) return
    const meta = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
    const shots = Array.isArray(meta.shots) ? meta.shots : []
    if (shots.length === 0) {
      setError('No shot list found. Generate a video script first using the video wizard.')
      return
    }

    setError('')
    setGeneratingClips(true)
    setClipProgress(0)

    // Persist the selected tier to DB before generation so n8n + status route can read it
    await patch({ generation_tier: generationTier })

    const res = await fetch('/api/content/generate-video', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        client_id:     clientId,
        item_id:       itemId,
        shots,
        quality:       clipQuality,
        tier:          generationTier,
        video_purpose: videoPurpose,
      }),
    })
    const data = await res.json()
    setGeneratingClips(false)

    if (!res.ok || !data.clip_queue) {
      setError(data.error || 'Failed to queue clips')
      return
    }

    setClipQueue(data.clip_queue)
    setPollingClips(true)

    // Poll status route until every clip is done or we hit the attempt cap.
    // 72 × 5s = 6 minutes — enough headroom for parallel Kling renders.
    let remaining = [...data.clip_queue]
    let allClips: any[] = []
    let attempts = 0

    while (remaining.length > 0 && attempts < 72) {
      await new Promise(r => setTimeout(r, 5000))

      const statusRes = await fetch('/api/content/generate-video/status', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ client_id: clientId, item_id: itemId, clip_queue: remaining }),
      })
      const statusData = await statusRes.json()

      if (!statusRes.ok) {
        setError(statusData.error || 'Clip status check failed')
        setPollingClips(false)
        return
      }

      allClips = [...allClips, ...(statusData.clips || [])]
        .filter((c, i, arr) => arr.findIndex(x => x.order === c.order) === i)
        .sort((a, b) => a.order - b.order)
      setClips(allClips)
      setClipProgress(statusData.progress_pct || 0)
      remaining = statusData.pending_queue || []

      if (statusData.status === 'complete' || statusData.status === 'complete_with_errors') {
        setPollingClips(false)
        if (allClips.length === 0) {
          // Surface fal.ai failure reasons so we can diagnose model access issues
          const reasons = (statusData.failed_clips || [])
            .map((f: any) => f.reason)
            .filter(Boolean)
            .slice(0, 3)
            .join(' | ')
          setError(reasons
            ? `Clips failed — ${reasons}`
            : 'All clips failed. Check fal.ai account access for the selected model.')
        } else {
          setClipQueue([]) // clear so allReady becomes true and Assemble button appears
          setSuccess(`${allClips.length} clips ready ✓`)
          // Persist completed clip URLs to assembly_manifest so they survive page reload
          try {
            await fetch(`/api/content/items/${itemId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                assembly_manifest: {
                  clips: allClips,
                  clip_queue: [],
                  clips_completed_at: new Date().toISOString(),
                },
              }),
            })
          } catch { /* non-critical — clips are in state */ }
        }
        return
      }
      attempts++
    }

    setPollingClips(false)
    if (allClips.length === 0) setError('Clip generation timed out. Try again.')
  }

  // ── Video assembly — fires the n8n Remotion render on Railway ─────────────
  async function assembleFinalVideo() {
    if (!item || clips.length === 0) return
    const meta = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
    const shots = Array.isArray(meta.shots) ? meta.shots : []

    setError('')
    setAssemblingVideo(true)

    const res = await fetch('/api/content/assemble-video', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        client_id:     clientId,
        item_id:       itemId,
        clips,
        voiceover_url: voiceoverUrl,
        shots,
        caption:       caption.trim(),
        hashtags:      hashtagList,
        platform:      item.platform,
      }),
    })
    const data = await res.json()
    setAssemblingVideo(false)

    if (!res.ok) {
      setError(data.error || 'Assembly failed to queue')
      return
    }

    setSuccess('Assembly job queued. Final MP4 will be ready in a few minutes.')
    setItem((prev: any) => ({ ...prev, status: 'assembling' }))
  }

  // ── Per-clip single-shot regeneration ─────────────────────────────────────
  async function regenerateSingleShot(shotOrder: number) {
    if (!item) return
    setRegenShotOrder(shotOrder)
    setError('')

    const meta = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
    const shots: any[] = Array.isArray(meta.shots) ? meta.shots : []
    const shot = shots.find((s: any) => s.order === shotOrder)

    const res = await fetch('/api/content/generate-video/regenerate-shot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_id:      itemId,
        client_id:    clientId,
        shot_order:   shotOrder,
        tier:         generationTier,
        video_purpose: videoPurpose,
        // Pass existing visual_prompt so operator can override it from shot editor
        updated_visual_prompt: shot?.visual_prompt,
        reference_image_urls:  shot?.reference_image_urls ?? [],
      }),
    })
    const data = await res.json()
    setRegenShotOrder(null)

    if (!res.ok) {
      setError(data.error || `Failed to regenerate shot ${shotOrder}`)
      return
    }

    setSuccess(`Shot ${shotOrder} requeued with ${data.model_used}. Polling for result…`)

    // Poll this one shot until it's done, then replace it in the clips state
    let attempts = 0
    const manifest = typeof item.assembly_manifest === 'string'
      ? JSON.parse(item.assembly_manifest || '{}') : (item.assembly_manifest || {})
    const clipQueue = Array.isArray(manifest.clip_queue) ? manifest.clip_queue : []
    const resubmitted = [{ ...clipQueue.find((c: any) => c.order === shotOrder), request_id: data.request_id, model: data.model_used }]

    while (attempts < 72) {
      await new Promise(r => setTimeout(r, 5000))
      attempts++
      const statusRes = await fetch('/api/content/generate-video/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, item_id: itemId, clip_queue: resubmitted }),
      })
      if (!statusRes.ok) continue
      const statusData = await statusRes.json()
      if (statusData.status === 'complete' || statusData.status === 'complete_with_errors') {
        const newClip = (statusData.clips || []).find((c: any) => c.order === shotOrder)
        if (newClip) {
          setClips(prev => prev.map(c => c.order === shotOrder ? newClip : c))
          setSuccess(`Shot ${shotOrder} replaced ✓`)
        }
        break
      }
    }
  }

  async function generateMusic() {
    if (!item) return
    setGeneratingMusic(true)
    setError('')
    const res = await fetch('/api/content/generate-music', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: itemId,
        mood: item.direction?.slice(0, 120) || 'warm upbeat marketing background music',
        duration_seconds: (() => {
          const meta = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
          const shots: any[] = Array.isArray(meta.shots) ? meta.shots : []
          return shots.reduce((sum: number, s: any) => sum + (s.duration_seconds || 5), 0) || 25
        })(),
        tier: generationTier,
      }),
    })
    const data = await res.json()
    setGeneratingMusic(false)
    if (res.ok && data.music_url) {
      setMusicUrl(data.music_url)
      setSuccess(`Music generated with ${data.provider_used} ✓`)
      setTimeout(() => setSuccess(''), 3000)
    } else {
      setError(data.error || 'Music generation failed')
    }
  }

  async function generateSfx() {
    if (!sfxDescription.trim()) {
      setError('Describe the sound effect first')
      return
    }
    setGeneratingSfx(true)
    setError('')
    const res = await fetch('/api/content/generate-sfx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        item_id: itemId,
        description: sfxDescription.trim(),
        duration_seconds: 3,
      }),
    })
    const data = await res.json()
    setGeneratingSfx(false)
    if (res.ok && data.sfx_url) {
      setSfxUrls(data.sfx_urls || [data.sfx_url])
      setSfxDescription('')
      setSuccess('SFX generated ✓')
      setTimeout(() => setSuccess(''), 3000)
    } else {
      setError(data.error || 'SFX generation failed')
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
          {(item.status === 'in_review' || item.status === 'revision_requested') && (
            <button onClick={() => regenerate(true)} disabled={saving || !revisionNotes.trim()} style={{ padding: '8px 16px', background: '#1a1410', border: '1px solid #8DB4A044', borderRadius: '8px', color: '#8DB4A0', fontSize: '12px', cursor: 'pointer', opacity: !revisionNotes.trim() ? 0.5 : 1 }}
              title={!revisionNotes.trim() ? 'Add revision notes below to regenerate' : 'Regenerate content with your feedback'}>
              🔄 Regenerate with feedback
            </button>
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

      {(item.status === 'assembling' || item.status === 'clips_ready') && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#0a0a1a', border: '1px solid #8AA8D444', borderRadius: '8px', padding: '16px', fontSize: '14px', color: '#8AA8D4', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '18px' }}>⚙</span>
            <div>
              <div style={{ fontWeight: '500', marginBottom: '4px' }}>Assembling final video…</div>
              <p style={{ margin: 0, fontSize: '12px', color: '#666', lineHeight: '1.5' }}>
                FFmpeg is downloading clips, mixing audio, and uploading the MP4. This takes 2–5 minutes.
                This page refreshes automatically when the video is ready.
              </p>
            </div>
          </div>
        </div>
      )}

      {item.status === 'draft' && (
        <div style={{ maxWidth: '1100px', margin: '20px auto 0', padding: '0 24px' }}>
          <div style={{ background: '#1a1410', border: '1px solid #8DB4A044', borderRadius: '8px', padding: '16px', fontSize: '14px', color: '#8DB4A0' }}>
            <div style={{ fontWeight: '500', marginBottom: '8px' }}>This item hasn't been generated yet</div>
            <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#888', lineHeight: '1.6' }}>
              To generate content (caption, image, hashtags), you need to approve this item from the calendar view. This keeps the topic planning review separate from content generation.
            </p>
            <a href={`/clients/${clientId}/calendar`} style={{ display: 'inline-block', padding: '8px 16px', background: '#8DB4A0', border: 'none', borderRadius: '6px', color: '#0f0f0f', fontSize: '13px', fontWeight: '500', textDecoration: 'none', cursor: 'pointer' }}>
              Go to calendar →
            </a>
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
                    ) : awaitingCarouselImages ? (
                      <div style={{ aspectRatio: '1', background: '#1a1a1a', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: '11px', color: '#444' }}>generating...</span>
                      </div>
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

          {/* Script review banner */}
          {item.status === 'script_review' && (
            <div style={{ marginBottom: '20px', padding: '14px 16px', background: '#1a1410', border: '1px solid #C4956A44', borderRadius: '8px' }}>
              <div style={{ fontWeight: '500', fontSize: '13px', color: '#C4956A', marginBottom: '4px' }}>Script ready — edit scenes, then generate voiceover</div>
              <p style={{ margin: 0, fontSize: '12px', color: '#666', lineHeight: 1.6 }}>
                Step 1: Review and edit scene spoken lines below. Step 2: Set generation quality, pick voice + tone, then Generate voiceover. Step 3: After approving audio, Generate clips.
              </p>
            </div>
          )}

          {/* Editable shot scenes — shown for all reels that have a shot list */}
          {isReel && editableShots.length > 0 && !isPublished && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Scenes</span>
                <button
                  onClick={saveShots}
                  disabled={savingShots}
                  style={{ fontSize: '11px', color: '#8DB4A0', background: '#0a1a14', border: '1px solid #3a5a3a', borderRadius: '6px', padding: '4px 12px', cursor: 'pointer' }}
                >
                  {savingShots ? 'Saving...' : '↓ Save scene changes'}
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '10px' }}>
                {editableShots.map((shot: any, idx: number) => (
                  <div key={idx} style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '10px', padding: '14px' }}>
                    <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', marginBottom: '10px' }}>
                      SHOT {shot.order || idx + 1} · {shot.duration_seconds}s
                    </div>

                    {/* Spoken line */}
                    <div style={{ marginBottom: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#4a6a4a', letterSpacing: '1px', marginBottom: '4px' }}>🎙 SPOKEN LINE (sent to ElevenLabs)</div>
                      <textarea
                        value={shot.spoken_line || ''}
                        onChange={e => setEditableShots(prev => prev.map((s, i) => i === idx ? { ...s, spoken_line: e.target.value } : s))}
                        rows={2}
                        style={{ ...input, fontSize: '13px', lineHeight: '1.6', color: '#8DB4A0', resize: 'vertical' as const }}
                        placeholder="Words spoken aloud — leave blank for silent shot"
                      />
                    </div>

                    {/* Visual prompt */}
                    <div style={{ marginBottom: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#4a4a6a', letterSpacing: '1px', marginBottom: '4px' }}>🎬 VISUAL PROMPT (sent to video model)</div>
                      <textarea
                        value={shot.visual_prompt || ''}
                        onChange={e => setEditableShots(prev => prev.map((s, i) => i === idx ? { ...s, visual_prompt: e.target.value } : s))}
                        rows={2}
                        style={{ ...input, fontSize: '12px', lineHeight: '1.5', color: '#8AA8D4', resize: 'vertical' as const }}
                        placeholder="Camera direction and visual description"
                      />
                    </div>

                    {/* Text overlay */}
                    <div>
                      <div style={{ fontSize: '10px', color: '#555', letterSpacing: '1px', marginBottom: '4px' }}>TEXT OVERLAY (on-screen text)</div>
                      <input
                        value={shot.text_overlay || ''}
                        onChange={e => setEditableShots(prev => prev.map((s, i) => i === idx ? { ...s, text_overlay: e.target.value } : s))}
                        style={{ ...input, fontSize: '12px' }}
                        placeholder="Optional on-screen text"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: '11px', color: '#444', marginTop: '8px', marginBottom: 0 }}>
                Edit scenes freely. Hit Save before generating voiceover — the spoken lines above become the ElevenLabs script.
              </p>
            </div>
          )}

          {/* Voiceover section */}
          {isReel && (script || voiceoverUrl || voiceoverText || editableShots.length > 0) && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Voiceover</span>
                {!isPublished && (
                  <button
                    onClick={() => regenerate(false)}
                    disabled={saving || generatingScript}
                    style={{ fontSize: '11px', color: '#555', background: 'transparent', border: '1px solid #2a2a2a', borderRadius: '6px', padding: '3px 10px', cursor: 'pointer' }}
                  >
                    {generatingScript ? 'Regenerating script...' : '↺ Regenerate script'}
                  </button>
                )}
              </div>

              {/* Generation tier toggle — always visible for reels so the operator
                  can switch between testing (cheap) and production (professional)
                  regardless of item status. Persisted to content_items.generation_tier. */}
              {!isPublished && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '14px', padding: '10px 12px', background: '#0f0f0f', border: '1px solid #1e1e1e', borderRadius: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#444', marginRight: '4px', whiteSpace: 'nowrap' as const }}>Generation quality</span>
                  <button
                    onClick={async () => { setGenerationTier('test'); await patch({ generation_tier: 'test' }) }}
                    style={{
                      padding: '4px 12px', borderRadius: '20px', fontSize: '11px', cursor: 'pointer',
                      border: generationTier === 'test' ? '1px solid #8AA8D4' : '1px solid #2a2a2a',
                      background: generationTier === 'test' ? '#0a1a2a' : 'transparent',
                      color: generationTier === 'test' ? '#8AA8D4' : '#555',
                    }}
                    title="MiniMax Speech HD for VO + Hailuo 02 for video. ~€0.50–1.50/reel. Use while building the pipeline."
                  >
                    Testing (~€0.50)
                  </button>
                  <button
                    onClick={async () => { setGenerationTier('production'); await patch({ generation_tier: 'production' }) }}
                    style={{
                      padding: '4px 12px', borderRadius: '20px', fontSize: '11px', cursor: 'pointer',
                      border: generationTier === 'production' ? '1px solid #C4956A' : '1px solid #2a2a2a',
                      background: generationTier === 'production' ? '#1a1410' : 'transparent',
                      color: generationTier === 'production' ? '#C4956A' : '#555',
                    }}
                    title="ElevenLabs v3 for VO + Veo 3.1 for video. ~€6–10/reel. Use for client delivery."
                  >
                    Production (~€6–10)
                  </button>
                  <span style={{ fontSize: '10px', color: '#333', marginLeft: '4px' }}>
                    {generationTier === 'test' ? '· MiniMax Speech + Veo 3.1 Fast (~$0.15/s)' : '· ElevenLabs v3 + Veo 3.1 (~$0.40/s)'}
                  </span>
                </div>
              )}

              {/* Delivery intent — one-line note from the script writer about
                  how the voiceover should feel. Helps the operator know what
                  to listen for when previewing the generated audio. */}
              {metadata.voiceover_notes && (
                <div style={{ marginBottom: '10px', padding: '10px 12px', background: '#141414', border: '1px solid #1e1e1e', borderRadius: '8px' }}>
                  <div style={{ fontSize: '10px', letterSpacing: '1px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '4px' }}>Delivery intent</div>
                  <p style={{ fontSize: '12px', color: '#888', margin: 0, lineHeight: 1.6, fontStyle: 'italic' as const }}>{metadata.voiceover_notes}</p>
                </div>
              )}

              {/* Spoken lines textarea — operator can edit before generating audio */}
              <div style={{ marginBottom: '4px', fontSize: '11px', color: '#444' }}>
                Spoken lines (what the voice actor reads — edit freely)
                {metadata.voice_performance && (
                  <span style={{ color: '#666', marginLeft: '8px' }}>
                    · Audio tags like <code style={{ color: '#8DB4A0' }}>[excited]</code>, <code style={{ color: '#8DB4A0' }}>[whispers]</code>, <code style={{ color: '#8DB4A0' }}>**emphasis**</code> are rendered as real performance by ElevenLabs v3.
                  </span>
                )}
              </div>
              <textarea
                style={{ ...input, minHeight: '90px', resize: 'vertical' as const, marginBottom: '12px', fontSize: '13px', lineHeight: '1.7', color: '#d0cdc6' }}
                value={voiceoverText}
                onChange={e => setVoiceoverText(e.target.value)}
                placeholder="Spoken lines derived from script. Regenerate script to refresh, or edit manually."
                disabled={isPublished}
              />

              {/* Tone pills */}
              <div style={{ marginBottom: '10px' }}>
                <div style={{ fontSize: '11px', color: '#444', marginBottom: '6px' }}>Tone</div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' as const }}>
                  {TONES.map(t => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedTone(t.id)}
                      disabled={isPublished}
                      title={t.desc}
                      style={{
                        padding: '5px 14px', borderRadius: '20px', fontSize: '12px', cursor: 'pointer',
                        border: selectedTone === t.id ? '1px solid #8DB4A0' : '1px solid #2a2a2a',
                        background: selectedTone === t.id ? '#0a1a14' : 'transparent',
                        color: selectedTone === t.id ? '#8DB4A0' : '#555',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Voice select */}
              <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '11px', color: '#444', minWidth: '36px' }}>Voice</label>
                <select
                  value={selectedVoice}
                  onChange={e => setSelectedVoice(e.target.value)}
                  disabled={isPublished}
                  style={{
                    background: '#111', border: '1px solid #2a2a2a', borderRadius: '6px',
                    color: '#888', fontSize: '13px', padding: '6px 10px', outline: 'none',
                    fontFamily: 'system-ui, sans-serif', flex: 1,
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
                    padding: '8px 18px', background: '#1a2a1a', border: '1px solid #3a5a3a',
                    borderRadius: '8px', color: '#8DB4A0', fontSize: '13px', cursor: 'pointer',
                    fontWeight: '500',
                  }}
                >
                  {generatingVoiceover ? 'Generating audio...' : '▶ Generate voiceover'}
                </button>

                <button
                  onClick={() => audioInputRef.current?.click()}
                  disabled={uploadingAudio || isPublished}
                  style={{
                    padding: '8px 14px', background: 'transparent', border: '1px solid #2a2a2a',
                    borderRadius: '8px', color: '#555', fontSize: '12px', cursor: 'pointer',
                  }}
                >
                  {uploadingAudio ? 'Uploading...' : '↑ Upload audio'}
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
                <div style={{ marginTop: '14px' }}>
                  <div style={{ fontSize: '10px', color: '#4a6a4a', letterSpacing: '2px', marginBottom: '6px' }}>AUDIO PREVIEW</div>
                  <audio
                    controls
                    src={voiceoverUrl}
                    style={{ width: '100%', borderRadius: '6px' }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Video clips — Kling clip generation + assembly, for reels/videos with a script */}
          {isReel && (() => {
            const meta = typeof item.metadata === 'string' ? JSON.parse(item.metadata || '{}') : (item.metadata || {})
            const shots: any[] = Array.isArray(meta.shots) ? meta.shots : []
            if (shots.length === 0) return null

            const busy = generatingClips || pollingClips
            const hasClips = clips.length > 0
            const allReady = hasClips && clipQueue.length === 0 && !pollingClips

            return (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px' }}>
                  Video clips
                </div>

                {/* Video purpose + quality picker — only relevant before first generation */}
                {!hasClips && !busy && (
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ fontSize: '11px', color: '#444', marginBottom: '6px', letterSpacing: '1px', textTransform: 'uppercase' as const }}>Video style</div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' as const, marginBottom: '10px' }}>
                      {([
                        { key: 'broll',          label: 'B-roll',       desc: generationTier === 'production' ? 'Veo 3.1 w/audio' : 'Veo 3.1 Fast' },
                        { key: 'spokesperson',   label: 'Spokesperson', desc: 'HappyHorse lip-sync' },
                        { key: 'product_motion', label: 'Product',      desc: generationTier === 'production' ? 'Kling v3 Pro i2v' : 'Kling v3 Std i2v' },
                        { key: 'artistic',       label: 'Artistic',     desc: generationTier === 'production' ? 'Seedance 2.0' : 'Seedance 2.0 Fast' },
                      ] as const).map(p => (
                        <button
                          key={p.key}
                          onClick={() => setVideoPurpose(p.key)}
                          title={p.desc}
                          style={{
                            padding: '5px 12px', borderRadius: '20px', fontSize: '12px', cursor: 'pointer',
                            border: videoPurpose === p.key ? '1px solid #8AA8D4' : '1px solid #2a2a2a',
                            background: videoPurpose === p.key ? '#0a1a2a' : 'transparent',
                            color: videoPurpose === p.key ? '#8AA8D4' : '#555',
                          }}
                        >
                          {p.label} <span style={{ fontSize: '10px', opacity: 0.6 }}>({p.desc})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Shot list preview */}
                <div style={{ background: '#0f0f0f', border: '1px solid #1a1a1a', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
                  <div style={{ fontSize: '11px', color: '#555', marginBottom: '8px' }}>
                    {shots.length} shots · ~{(shots.length * (clipQuality === 'pro' ? 1.40 : 0.35)).toFixed(2)}€ estimate
                  </div>
                  {shots.map((shot: any) => (
                    <div key={shot.order} style={{ marginBottom: '10px', paddingBottom: '10px', borderBottom: '1px solid #141414' }}>
                      <div style={{ display: 'flex', gap: '10px', fontSize: '12px', color: '#666', marginBottom: '4px' }}>
                        <span style={{ color: '#333', minWidth: '56px', flexShrink: 0 }}>SHOT {shot.order}</span>
                        <span style={{ flex: 1, color: '#555' }}>{String(shot.visual_prompt || '').slice(0, 100)}…</span>
                        <span style={{ color: '#333', flexShrink: 0 }}>{shot.duration_seconds}s</span>
                      </div>
                      {shot.spoken_line && (
                        <div style={{ display: 'flex', gap: '10px', fontSize: '12px', marginLeft: '66px' }}>
                          <span style={{ color: '#4a6a4a', flexShrink: 0 }}>🎙</span>
                          <span style={{ color: '#8DB4A0', fontStyle: 'italic' as const }}>{shot.spoken_line}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Progress bar */}
                {pollingClips && (
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '12px', color: '#555' }}>Rendering with Kling...</span>
                      <span style={{ fontSize: '12px', color: '#8DB4A0' }}>{clipProgress}%</span>
                    </div>
                    <div style={{ background: '#1a1a1a', borderRadius: '4px', height: '4px', overflow: 'hidden' }}>
                      <div style={{ background: '#8DB4A0', height: '100%', width: `${clipProgress}%`, transition: 'width 0.5s ease' }} />
                    </div>
                    <p style={{ fontSize: '11px', color: '#444', marginTop: '6px', marginBottom: 0 }}>
                      Takes 2–5 minutes. Safe to leave this page — n8n picks up pending clips every 2 min.
                    </p>
                  </div>
                )}

                {/* Clip thumbnails */}
                {hasClips && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
                    {clips.map(clip => (
                      <div key={clip.order} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ position: 'relative' }}>
                          <video
                            src={clip.url}
                            controls
                            muted
                            style={{ width: '100%', borderRadius: '6px', border: '1px solid #1e1e1e', display: 'block' }}
                          />
                          <div style={{ position: 'absolute', top: 4, left: 4, background: 'rgba(0,0,0,0.7)', borderRadius: '4px', padding: '2px 6px', fontSize: '10px', color: '#aaa' }}>
                            {clip.order}
                          </div>
                        </div>
                        <button
                          onClick={() => regenerateSingleShot(clip.order)}
                          disabled={regenShotOrder !== null || generatingClips || pollingClips}
                          style={{
                            padding: '4px 8px',
                            background: regenShotOrder === clip.order ? '#1a1a2a' : 'transparent',
                            border: '1px solid #2a2a3a',
                            borderRadius: '6px',
                            color: regenShotOrder === clip.order ? '#6a8aaa' : '#555',
                            fontSize: '11px',
                            cursor: (regenShotOrder !== null || generatingClips) ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {regenShotOrder === clip.order ? '↺ regenerating…' : '↺ redo shot'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Soft voiceover reminder — clips can be generated without audio */}
                {!voiceoverUrl && !hasClips && (
                  <div style={{ padding: '10px 12px', background: '#141414', border: '1px solid #2a2a2a', borderRadius: '8px', marginBottom: '12px', fontSize: '12px', color: '#555' }}>
                    No voiceover yet — you can still generate clips and publish without audio, or generate voiceover above first.
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
                  <button
                    onClick={generateClipsForItem}
                    disabled={busy || isPublished}
                    style={{
                      padding: '8px 16px',
                      background: busy ? '#1a1a1a' : (hasClips ? 'transparent' : '#1a2a1a'),
                      border: hasClips ? '1px solid #2a2a2a' : '1px solid #3a5a3a',
                      borderRadius: '8px',
                      color: busy ? '#444' : (hasClips ? '#666' : '#8DB4A0'),
                      fontSize: '13px',
                      cursor: busy ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {pollingClips
                      ? `Rendering... ${clips.length}/${shots.length}`
                      : generatingClips
                      ? 'Submitting to Kling...'
                      : hasClips
                      ? '↺ Regenerate clips'
                      : `▶ Generate ${shots.length} clips`}
                  </button>

                  {allReady && (
                    <button
                      onClick={assembleFinalVideo}
                      disabled={assemblingVideo || isPublished}
                      style={{
                        padding: '8px 16px',
                        background: '#f0ede6',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#0f0f0f',
                        fontSize: '13px',
                        fontWeight: '500',
                        cursor: assemblingVideo ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {assemblingVideo ? 'Queuing assembly...' : '▶ Assemble final video'}
                    </button>
                  )}
                </div>

                {item.video_url && (
                  <div style={{ marginTop: '12px' }}>
                    <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#4a6a4a', textTransform: 'uppercase' as const, marginBottom: '6px' }}>
                      ✓ Final video
                    </div>
                    <video src={item.video_url} controls style={{ width: '100%', borderRadius: '8px', border: '1px solid #1e1e1e' }} />
                  </div>
                )}
              </div>
            )
          })()}

          {/* Cinematic directives — operator-only camera notes from script */}
          {isReel && metadata.cinematic_directives && (
            <div style={{ marginBottom: '16px', padding: '10px 14px', background: '#0a0a14', border: '1px solid #2a2a4a', borderRadius: '8px' }}>
              <div style={{ fontSize: '10px', letterSpacing: '2px', color: '#4a4a8a', textTransform: 'uppercase' as const, marginBottom: '4px' }}>🎬 Cinematic directives</div>
              <p style={{ fontSize: '12px', color: '#6a6aaa', margin: 0, lineHeight: 1.5, fontStyle: 'italic' as const }}>{metadata.cinematic_directives}</p>
            </div>
          )}

          {/* Music + SFX section */}
          {isReel && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' as const, marginBottom: '12px' }}>
                Music & Sound
              </div>

              {/* Background music */}
              <div style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '8px', padding: '12px', marginBottom: '10px' }}>
                <div style={{ fontSize: '11px', color: '#555', marginBottom: '8px' }}>Background music</div>
                {musicUrl && (
                  <audio controls src={musicUrl} style={{ width: '100%', borderRadius: '4px', marginBottom: '8px' }} />
                )}
                <button
                  onClick={generateMusic}
                  disabled={generatingMusic || isPublished}
                  style={{
                    padding: '7px 14px', background: generatingMusic ? '#1a1a1a' : '#0a1a0a',
                    border: '1px solid #2a4a2a', borderRadius: '6px', color: generatingMusic ? '#444' : '#8DB4A0',
                    fontSize: '12px', cursor: 'pointer',
                  }}
                >
                  {generatingMusic ? 'Generating...' : musicUrl ? '↺ Regenerate music' : '▶ Generate music (MiniMax)'}
                </button>
              </div>

              {/* Sound effects */}
              <div style={{ background: '#141414', border: '1px solid #1e1e1e', borderRadius: '8px', padding: '12px' }}>
                <div style={{ fontSize: '11px', color: '#555', marginBottom: '8px' }}>Sound effects</div>
                {sfxUrls.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '6px', marginBottom: '10px' }}>
                    {sfxUrls.map((url, i) => (
                      <audio key={i} controls src={url} style={{ width: '100%', borderRadius: '4px' }} />
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    value={sfxDescription}
                    onChange={e => setSfxDescription(e.target.value.slice(0, 200))}
                    placeholder="Describe the sound effect (e.g. pizza oven door slam)"
                    disabled={isPublished}
                    style={{
                      flex: 1, padding: '6px 10px', background: '#111', border: '1px solid #2a2a2a',
                      borderRadius: '6px', color: '#f0ede6', fontSize: '12px', outline: 'none',
                      fontFamily: 'system-ui, sans-serif',
                    }}
                  />
                  <button
                    onClick={generateSfx}
                    disabled={generatingSfx || !sfxDescription.trim() || isPublished}
                    style={{
                      padding: '6px 14px', background: '#0a1a0a', border: '1px solid #2a4a2a',
                      borderRadius: '6px', color: '#8DB4A0', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' as const,
                    }}
                  >
                    {generatingSfx ? 'Generating...' : '+ Add SFX'}
                  </button>
                </div>
              </div>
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
