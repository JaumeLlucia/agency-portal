'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'

const PLATFORMS = ['instagram', 'linkedin', 'tiktok', 'facebook']

const CONTENT_TYPES: Record<string, string[]> = {
  instagram: ['post', 'story', 'reel', 'carousel'],
  linkedin:  ['post', 'article'],
  tiktok:    ['post', 'carousel', 'video'],
  facebook:  ['post', 'story'],
}

// These types use the video wizard — redirect instead of in-page generation
const VIDEO_TYPES = new Set(['reel', 'video'])

export default function NewContentPage() {
  const params   = useParams()
  const router   = useRouter()
  const clientId = params.id as string

  const [client,   setClient]   = useState<any>(null)
  const [brand,    setBrand]    = useState<any>(null)
  const [loading,  setLoading]  = useState(true)

  const [platform,    setPlatform]    = useState('instagram')
  const [contentType, setContentType] = useState('post')
  const [pillar,      setPillar]      = useState('')
  const [direction,   setDirection]   = useState('')
  const [scheduledAt, setScheduledAt] = useState('')

  const [generating,      setGenerating]      = useState(false)
  const [generatingImage, setGeneratingImage] = useState<number | 'main' | null>(null)
  const [result,          setResult]          = useState<any>(null)
  const [itemId,          setItemId]          = useState<string | null>(null)
  const [error,           setError]           = useState('')
  const [lastImageInfo,   setLastImageInfo]   = useState<{ model: string; mode: string } | null>(null)

  // Suggest directions state
  const [suggestions,        setSuggestions]        = useState<string[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [showSuggestions,    setShowSuggestions]    = useState(false)

  // Reference images for this specific post
  const [referenceImages,   setReferenceImages]   = useState<any[]>([])
  const [uploadingRefImage, setUploadingRefImage] = useState(false)
  const refFileInputRef = useRef<HTMLInputElement>(null)

  const isVideoType = VIDEO_TYPES.has(contentType)

  useEffect(() => {
    async function load() {
      try {
        const [cr, br] = await Promise.all([
          fetch(`/api/clients/${clientId}`),
          fetch(`/api/clients/${clientId}/brand`),
        ])
        const { client } = await cr.json()
        const { brand }  = await br.json()
        setClient(client)
        setBrand(brand)
        if (brand?.content_pillars?.[0]) setPillar(brand.content_pillars[0])
      } catch (e) {
        console.error('Load error:', e)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [clientId])

  // Reset content type when platform changes
  useEffect(() => {
    const types = CONTENT_TYPES[platform] || []
    if (!types.includes(contentType)) setContentType(types[0] || 'post')
  }, [platform])

  function goToVideoWizard() {
    const params = new URLSearchParams({
      platform,
      ...(pillar    ? { pillar }    : {}),
      ...(direction ? { direction } : {}),
    })
    router.push(`/clients/${clientId}/content/new-video?${params}`)
  }

  async function generate() {
    setGenerating(true)
    setError('')
    setResult(null)

    const res = await fetch('/api/content/generate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        client_id:    clientId,
        // Pass item_id when regenerating so the route updates instead of inserting
        ...(itemId ? { item_id: itemId } : {}),
        platform,
        content_type: contentType,
        pillar,
        direction:    direction.trim(),
        // Reference images for this post — Claude sees these as vision inputs
        ...(referenceImages.length > 0 ? { reference_images: referenceImages.map(img => img.url) } : {}),
      }),
    })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Generation failed')
      setGenerating(false)
      return
    }

    setResult(data)
    // The generate route returns the item_id it created or updated
    if (data.item_id) setItemId(data.item_id)
    setGenerating(false)
  }

  async function generateImage(slideIndex?: number) {
    if (!result) return

    setGeneratingImage(slideIndex !== undefined ? slideIndex : 'main')

    let res: Response
    let data: any

    if (slideIndex !== undefined) {
      // Carousel slide — generate one image anchored to the shared visual series
      const slidePrompt = result.slides?.[slideIndex]?.image_prompt
      if (!slidePrompt) { setGeneratingImage(null); return }

      res  = await fetch('/api/content/generate-image', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          item_id:      itemId,
          client_id:    clientId,
          prompt:       slidePrompt,
          series_anchor: result.visual_series_anchor,
          slide_number:  slideIndex + 1,
          slide_index:   slideIndex,
          total_slides:  result.slides.length || 5,
          platform,
          content_type:  'carousel',
          client_tier:   client?.tier || 'starter',
        }),
      })
      data = await res.json()
    } else {
      // Single / main image
      const prompt = result.image_prompt
      if (!prompt) { setGeneratingImage(null); return }

      res  = await fetch('/api/content/generate-image', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          item_id:      itemId,
          client_id:    clientId,
          prompt,
          platform,
          content_type: contentType,
          client_tier:  client?.tier || 'starter',
        }),
      })
      data = await res.json()
    }

    if (res.ok && data.image_url) {
      if (data.model_used) setLastImageInfo({ model: data.model_used, mode: data.mode_used || '' })
      if (slideIndex !== undefined) {
        setResult((prev: any) => {
          const slides = [...(prev.slides || [])]
          slides[slideIndex] = { ...slides[slideIndex], image_url: data.image_url }
          return { ...prev, slides }
        })
      } else {
        setResult((prev: any) => ({ ...prev, image_url: data.image_url }))
      }
    } else {
      setError(data.error || 'Image generation failed')
    }
    setGeneratingImage(null)
  }

  async function updateSchedule() {
    if (!itemId || !scheduledAt) return
    await fetch(`/api/content/items/${itemId}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ scheduled_at: new Date(scheduledAt).toISOString() }),
    })
  }

  async function suggestDirections() {
    setLoadingSuggestions(true)
    setShowSuggestions(false)
    try {
      const res  = await fetch('/api/content/suggest-directions', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          client_id:    clientId,
          pillar,
          content_type: contentType,
          platform,
        }),
      })
      const data = await res.json()
      if (res.ok && data.suggestions?.length > 0) {
        setSuggestions(data.suggestions)
        setShowSuggestions(true)
      }
    } catch {
      // Silently ignore suggestion errors
    } finally {
      setLoadingSuggestions(false)
    }
  }

  async function uploadReferenceImage(file: File) {
    if (referenceImages.length >= 3) {
      setError('Maximum 3 reference images per post')
      return
    }
    setUploadingRefImage(true)
    setError('')

    const formData = new FormData()
    formData.append('client_id', clientId)
    formData.append('file', file)
    if (itemId) formData.append('item_id', itemId)

    const res = await fetch('/api/content/upload-reference-image', { method: 'POST', body: formData })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Upload failed')
    } else {
      setReferenceImages(prev => [...prev, data.image])
    }
    setUploadingRefImage(false)
    if (refFileInputRef.current) refFileInputRef.current.value = ''
  }

  function removeReferenceImage(id: string) {
    setReferenceImages(prev => prev.filter(img => img.id !== id))
  }

  function startNewPost() {
    setResult(null)
    setItemId(null)
    setError('')
    setReferenceImages([])
  }

  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#F5F2EB',
    border: '1px solid #CEC8B5', borderRadius: '8px', color: '#3C3C3C',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
  }
  const label: React.CSSProperties = {
    fontSize: '11px', letterSpacing: '2px', color: '#6B7B84',
    textTransform: 'uppercase', marginBottom: '8px', display: 'block',
  }
  const chipBase: React.CSSProperties = {
    padding: '6px 14px', borderRadius: '20px', fontSize: '13px',
    cursor: 'pointer', border: '1px solid #CEC8B5', background: 'transparent', color: '#6B7B84',
  }
  const chipActive: React.CSSProperties = {
    ...chipBase, border: '1px solid #6B7B84', background: '#E1DBC9', color: '#6B7B84',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#6B7B84' }}>Loading...</span>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #CEC8B5', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <a href={`/clients/${clientId}`} style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>← {client?.name}</a>
        <span style={{ color: '#CEC8B5' }}>|</span>
        <span style={{ fontSize: '13px' }}>New content</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: result ? '1fr 1fr' : '1fr', maxWidth: '1200px', margin: '0 auto', padding: '40px 24px', gap: '32px' }}>

        {/* Left — Config */}
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '32px' }}>Generate content</h1>

          {error && (
            <div style={{ background: '#E1DBC9', border: '1px solid #E1DBC9', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', fontSize: '14px', color: '#9b3b2f' }}>
              {error}
            </div>
          )}

          {/* Platform */}
          <div style={{ marginBottom: '24px' }}>
            <span style={label}>Platform</span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
              {PLATFORMS.map(p => (
                <button key={p} onClick={() => setPlatform(p)} style={platform === p ? chipActive : chipBase}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Content type */}
          <div style={{ marginBottom: '24px' }}>
            <span style={label}>Content type</span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
              {(CONTENT_TYPES[platform] || []).map(t => (
                <button key={t} onClick={() => setContentType(t)}
                  style={contentType === t ? chipActive : chipBase}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Pillar */}
          <div style={{ marginBottom: '24px' }}>
            <span style={label}>Content pillar</span>
            {brand?.content_pillars?.length > 0 ? (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const }}>
                {brand.content_pillars.map((p: string) => (
                  <button key={p} onClick={() => setPillar(p)}
                    style={pillar === p
                      ? { ...chipBase, border: '1px solid #5E4B3B', background: '#E1DBC9', color: '#5E4B3B' }
                      : chipBase}
                  >
                    {p}
                  </button>
                ))}
              </div>
            ) : (
              <input style={input} value={pillar} onChange={e => setPillar(e.target.value)} placeholder="Educational, Behind the scenes..." />
            )}
          </div>

          {/* Direction */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span style={{ ...label, marginBottom: 0 }}>Direction <span style={{ color: '#CEC8B5', textTransform: 'none' as const, letterSpacing: 0 }}>— optional brief</span></span>
              <button
                onClick={suggestDirections}
                disabled={loadingSuggestions}
                style={{
                  fontSize: '11px', color: '#6B7B84', background: 'transparent',
                  border: '1px solid #CEC8B5', borderRadius: '4px',
                  padding: '2px 8px', cursor: loadingSuggestions ? 'not-allowed' : 'pointer',
                }}
              >
                {loadingSuggestions ? '...' : '✦ Suggest'}
              </button>
            </div>
            <textarea
              style={{ ...input, minHeight: '100px', resize: 'vertical' as const }}
              value={direction}
              onChange={e => setDirection(e.target.value.slice(0, 2000))}
              placeholder="Topic, angle, key message, specific details to include..."
            />
            <div style={{ fontSize: '11px', color: '#CEC8B5', marginTop: '4px', textAlign: 'right' as const }}>{direction.length}/2000</div>

            {/* Suggestions dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column' as const, gap: '6px' }}>
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => { setDirection(s); setShowSuggestions(false) }}
                    style={{
                      padding: '10px 12px', background: '#ffffff',
                      border: '1px solid #CEC8B5', borderRadius: '6px',
                      cursor: 'pointer', fontSize: '13px', color: '#5E4B3B',
                      textAlign: 'left' as const, width: '100%',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#3C3C3C' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = '#5E4B3B' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Reference Images */}
          {!isVideoType && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={label}>Reference images <span style={{ color: '#CEC8B5', textTransform: 'none' as const, letterSpacing: 0 }}>— optional, max 3</span></span>
              </div>
              <p style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '10px', lineHeight: 1.5 }}>
                Upload photos of what this post is about — today's dish, a product shot, an event. Claude will analyze them and base the caption and image prompt on what it actually sees.
              </p>

              {/* Uploaded reference images */}
              {referenceImages.length > 0 && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' as const, marginBottom: '10px' }}>
                  {referenceImages.map((img: any) => (
                    <div key={img.id} style={{ position: 'relative' as const, width: '80px', height: '80px' }}>
                      <img src={img.url} alt="Reference" style={{ width: '80px', height: '80px', objectFit: 'cover' as const, borderRadius: '6px', border: '1px solid #CEC8B5' }} />
                      <button
                        onClick={() => removeReferenceImage(img.id)}
                        style={{
                          position: 'absolute' as const, top: '2px', right: '2px',
                          background: 'rgba(0,0,0,0.8)', border: 'none', borderRadius: '3px',
                          color: '#5E4B3B', fontSize: '11px', cursor: 'pointer', padding: '1px 5px', lineHeight: 1,
                        }}
                      >×</button>
                    </div>
                  ))}
                </div>
              )}

              {referenceImages.length < 3 && (
                <>
                  <button
                    onClick={() => refFileInputRef.current?.click()}
                    disabled={uploadingRefImage}
                    style={{
                      padding: '7px 14px', background: 'transparent',
                      border: '1px dashed #CEC8B5', borderRadius: '6px',
                      color: uploadingRefImage ? '#6B7B84' : '#6B7B84', fontSize: '12px',
                      cursor: uploadingRefImage ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {uploadingRefImage ? 'Analyzing image...' : '+ Add reference image'}
                  </button>
                  <input
                    ref={refFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={e => {
                      const f = e.target.files?.[0]
                      if (f) uploadReferenceImage(f)
                    }}
                  />
                </>
              )}
            </div>
          )}


          {/* VIDEO REDIRECT CARD */}
          {isVideoType ? (
            <div style={{
              background: '#ffffff', border: '1px solid #E1DBC9',
              borderRadius: '12px', padding: '24px',
            }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#2D4530', textTransform: 'uppercase', marginBottom: '12px' }}>
                {platform === 'tiktok' ? 'TikTok Video' : 'Instagram Reel'} — Video wizard
              </div>
              <p style={{ fontSize: '13px', color: '#6B7B84', marginBottom: '20px', lineHeight: 1.6 }}>
                Videos use a dedicated 4-step workflow: AI script → voiceover → video clips → assembly. Your pillar and direction will carry over.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={goToVideoWizard}
                  style={{
                    padding: '11px 24px', background: '#3C3C3C', color: '#F5F2EB',
                    border: 'none', borderRadius: '8px', fontSize: '13px',
                    fontWeight: '500', cursor: 'pointer',
                  }}
                >
                  Open video wizard →
                </button>
                <a
                  href={`/clients/${clientId}/content/new-video`}
                  style={{
                    padding: '11px 20px', background: 'transparent', color: '#6B7B84',
                    border: '1px solid #CEC8B5', borderRadius: '8px', fontSize: '13px',
                    textDecoration: 'none', display: 'inline-block',
                  }}
                >
                  Start fresh
                </a>
              </div>
            </div>
          ) : (
            <button
              onClick={generate}
              disabled={generating}
              style={{
                width: '100%', padding: '14px',
                background: generating ? '#E1DBC9' : '#3C3C3C',
                color: generating ? '#6B7B84' : '#F5F2EB',
                border: 'none', borderRadius: '10px', fontSize: '15px',
                fontWeight: '500', cursor: generating ? 'not-allowed' : 'pointer',
              }}
            >
              {generating ? 'Generating...' : '✦ Generate'}
            </button>
          )}
        </div>

        {/* Right — Result */}
        {result && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '400', margin: 0, color: '#5E4B3B' }}>Result</h2>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              {result.model_used && (
                <span style={{ fontSize: '10px', color: '#6B7B84', padding: '2px 8px', border: '1px solid #CEC8B5', borderRadius: '4px' }}>
                  ✦ {result.model_used.replace('claude-', '').replace('-4-', ' ')}
                </span>
              )}
              {lastImageInfo && (
                <span style={{ fontSize: '10px', color: '#6B7B84', padding: '2px 8px', border: '1px solid #CEC8B5', borderRadius: '4px' }}>
                  img: {lastImageInfo.model.split('/').pop()} · {lastImageInfo.mode}
                </span>
              )}
            </div>
          </div>

            {/* Carousel slides */}
            {result.slides && result.slides.length > 0 ? (
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '12px' }}>
                  Carousel — {result.slides.length} slides
                </div>

                {/* Visual series anchor */}
                {result.visual_series_anchor && (
                  <div style={{
                    background: '#E1DBC9', border: '1px solid #E1DBC9',
                    borderRadius: '8px', padding: '12px 16px', marginBottom: '16px',
                  }}>
                    <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#2D4530', textTransform: 'uppercase' as const, marginBottom: '6px' }}>
                      Visual series — all {result.slides.length} images will share this world
                    </div>
                    <div style={{ fontSize: '13px', color: '#2D4530', fontStyle: 'italic' }}>
                      {result.visual_series_anchor}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '12px' }}>
                  {result.slides.map((slide: any, i: number) => (
                    <div key={i} style={{ background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '10px', padding: '16px' }}>
                      <div style={{ fontSize: '10px', color: '#6B7B84', marginBottom: '8px' }}>SLIDE {slide.slide_number || i + 1}</div>
                      <div style={{ fontSize: '14px', fontWeight: '500', color: '#3C3C3C', marginBottom: '6px' }}>{slide.headline}</div>
                      <div style={{ fontSize: '13px', color: '#5E4B3B', marginBottom: '10px', lineHeight: 1.5 }}>{slide.body}</div>
                      {slide.image_url ? (
                        <img src={slide.image_url} alt="" style={{ width: '100%', borderRadius: '6px', display: 'block' }} />
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ fontSize: '11px', color: '#6B7B84', flex: 1, fontStyle: 'italic' }}>{slide.image_prompt?.slice(0, 80)}...</div>
                          <button
                            onClick={() => generateImage(i)}
                            disabled={generatingImage !== null}
                            style={{ padding: '6px 12px', background: '#E1DBC9', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap' as const }}
                          >
                            {generatingImage === i ? '...' : '→ Image'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Single image */
              <div style={{ marginBottom: '20px' }}>
                {result.image_url ? (
                  <img src={result.image_url} alt="Generated" style={{ width: '100%', borderRadius: '10px', display: 'block', border: '1px solid #CEC8B5' }} />
                ) : (
                  <div style={{ background: '#ffffff', border: '1px dashed #CEC8B5', borderRadius: '10px', padding: '24px', textAlign: 'center' as const }}>
                    <p style={{ fontSize: '13px', color: '#6B7B84', marginBottom: '12px' }}>
                      Prompt: <em style={{ color: '#6B7B84' }}>{result.image_prompt?.slice(0, 120)}...</em>
                    </p>
                    <button
                      onClick={() => generateImage()}
                      disabled={generatingImage !== null}
                      style={{ padding: '10px 20px', background: '#E1DBC9', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#5E4B3B', fontSize: '13px', cursor: generatingImage !== null ? 'not-allowed' : 'pointer' }}
                    >
                      {generatingImage === 'main' ? 'Generating...' : '→ Generate image'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Caption */}
            <div style={{ background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '10px', padding: '20px', marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' as const, marginBottom: '12px' }}>Caption</div>
              <p style={{ fontSize: '14px', color: '#5E4B3B', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap' as const }}>{result.caption}</p>
              {result.hashtags?.length > 0 && (
                <p style={{ fontSize: '13px', color: '#6B7B84', marginTop: '12px', marginBottom: 0 }}>
                  {result.hashtags.map((h: string) => `#${h}`).join(' ')}
                </p>
              )}
            </div>

            {result.pillar && (
              <div style={{ marginBottom: '16px' }}>
                <span style={{ fontSize: '11px', color: '#6B7B84' }}>Pillar: </span>
                <span style={{ fontSize: '11px', color: '#5E4B3B' }}>{result.pillar}</span>
              </div>
            )}

            {/* Schedule */}
            <div style={{ marginBottom: '20px' }}>
              <span style={label}>Schedule for</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="datetime-local"
                  style={{ ...input, flex: 1 }}
                  value={scheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                />
                <button
                  onClick={updateSchedule}
                  style={{ padding: '10px 16px', background: '#E1DBC9', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#5E4B3B', fontSize: '13px', cursor: 'pointer' }}
                >
                  Set
                </button>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px' }}>
              {itemId ? (
                <a
                  href={`/clients/${clientId}/content/${itemId}`}
                  style={{
                    flex: 1, display: 'block', textAlign: 'center' as const,
                    padding: '12px', background: '#3C3C3C', color: '#F5F2EB',
                    borderRadius: '8px', fontSize: '14px', fontWeight: '500', textDecoration: 'none',
                  }}
                >
                  Review & approve →
                </a>
              ) : (
                <div style={{ flex: 1, padding: '12px', background: '#E1DBC9', borderRadius: '8px', fontSize: '13px', color: '#9b3b2f', textAlign: 'center' }}>
                  Save failed. Try regenerating.
                </div>
              )}
              <button
                onClick={generate}
                disabled={generating}
                style={{ padding: '12px 20px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '14px', cursor: 'pointer' }}
              >
                ↺ Regenerate
              </button>
              <button
                onClick={startNewPost}
                style={{ padding: '12px 20px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '14px', cursor: 'pointer' }}
              >
                + New post
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
