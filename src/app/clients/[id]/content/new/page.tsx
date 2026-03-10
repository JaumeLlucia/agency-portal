'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

const PLATFORMS = ['instagram', 'linkedin', 'facebook', 'tiktok', 'twitter', 'email']
const CONTENT_TYPES: Record<string, string[]> = {
  instagram: ['post', 'reel', 'story'],
  linkedin: ['post', 'newsletter'],
  facebook: ['post', 'story'],
  tiktok: ['reel'],
  twitter: ['post'],
  email: ['newsletter'],
}

export default function NewContentPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.id as string

  const [clientName, setClientName] = useState('')
  const [pillars, setPillars] = useState<string[]>([])
  const [platform, setPlatform] = useState('instagram')
  const [contentType, setContentType] = useState('post')
  const [pillar, setPillar] = useState('')
  const [direction, setDirection] = useState('')
  const [isHero, setIsHero] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    caption: string
    hashtags: string[]
    image_prompt: string
    pillar: string
    model_used: string
    estimated_cost_eur: number
  } | null>(null)

  useEffect(() => {
    fetch(`/api/clients/${clientId}/brand`)
      .then(r => r.json())
      .then(data => {
        if (data.client) setClientName(data.client.name)
        if (data.brand?.content_pillars) setPillars(data.brand.content_pillars)
      })
  }, [clientId])

  // Reset content type when platform changes
  useEffect(() => {
    const types = CONTENT_TYPES[platform] || ['post']
    if (!types.includes(contentType)) setContentType(types[0])
  }, [platform])

  async function handleGenerate() {
    setGenerating(true)
    setError('')
    setResult(null)

    const res = await fetch('/api/content/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        platform,
        content_type: contentType,
        pillar,
        direction,
        is_hero: isHero,
      }),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Generation failed')
    } else {
      setResult(data)
    }
    setGenerating(false)
  }

  async function handleSave() {
    if (!result) return
    setSaving(true)

    const res = await fetch('/api/content/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        platform,
        content_type: contentType,
        pillar: result.pillar,
        caption: result.caption,
        hashtags: result.hashtags,
        image_prompt: result.image_prompt,
        model_used: result.model_used,
        generation_cost: result.estimated_cost_eur,
      }),
    })

    const data = await res.json()
    if (res.ok) {
      router.push(`/content/${data.id}`)
    } else {
      setError(data.error || 'Save failed')
      setSaving(false)
    }
  }

  const input = {
    width: '100%', padding: '12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px',
    color: '#f0ede6', fontSize: '14px', boxSizing: 'border-box' as const, outline: 'none',
  }

  const chip = (active: boolean) => ({
    padding: '8px 16px', borderRadius: '6px', border: `1px solid ${active ? '#8DB4A0' : '#2a2a2a'}`,
    background: active ? '#8DB4A022' : '#111', color: active ? '#8DB4A0' : '#555',
    cursor: 'pointer' as const, fontSize: '13px',
  })

  const section = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6' }}>

      {/* Header */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '20px 40px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, background: '#0f0f0f', zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '14px', textDecoration: 'none' }}>
            ← {clientName}
          </a>
          <span style={{ color: '#2a2a2a' }}>/</span>
          <span style={{ fontSize: '14px' }}>New content</span>
        </div>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Platform */}
        <div style={section}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>Platform</div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {PLATFORMS.map(p => (
              <button key={p} onClick={() => setPlatform(p)} style={chip(platform === p)}>
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Content type */}
        <div style={section}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '16px' }}>Content type</div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(CONTENT_TYPES[platform] || ['post']).map(t => (
              <button key={t} onClick={() => setContentType(t)} style={chip(contentType === t)}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Pillar + direction */}
        <div style={section}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {pillars.length > 0 && (
              <div>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Content pillar</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button onClick={() => setPillar('')} style={chip(pillar === '')}>Any</button>
                  {pillars.map(p => (
                    <button key={p} onClick={() => setPillar(p)} style={chip(pillar === p)}>{p}</button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '8px' }}>
                Direction <span style={{ color: '#333', letterSpacing: '0' }}>(optional)</span>
              </div>
              <textarea
                value={direction}
                onChange={e => setDirection(e.target.value)}
                maxLength={500}
                placeholder="e.g. Focus on our summer promotion, mention the new location..."
                style={{ ...input, minHeight: '80px', resize: 'vertical' }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <input type="checkbox" id="hero" checked={isHero} onChange={e => setIsHero(e.target.checked)}
                style={{ width: '16px', height: '16px', cursor: 'pointer' }} />
              <label htmlFor="hero" style={{ fontSize: '13px', color: '#888', cursor: 'pointer' }}>
                Hero / campaign post — use Claude Sonnet regardless of platform
              </label>
            </div>
          </div>
        </div>

        {/* Generate button */}
        <button onClick={handleGenerate} disabled={generating} style={{
          width: '100%', padding: '16px', background: generating ? '#1a1a1a' : '#f0ede6',
          color: generating ? '#444' : '#0f0f0f', border: 'none', borderRadius: '10px',
          fontSize: '15px', fontWeight: '600', cursor: generating ? 'not-allowed' : 'pointer',
          marginBottom: '24px', transition: 'all 0.15s',
        }}>
          {generating ? 'Generating...' : 'Generate content'}
        </button>

        {error && (
          <div style={{ padding: '16px', background: '#1a0f0f', border: '1px solid #e8746122', borderRadius: '8px', color: '#e87461', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        {/* Result */}
        {result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

            <div style={section}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase' }}>Caption</div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '11px', color: '#333' }}>
                  <span>{result.model_used}</span>
                  <span>€{result.estimated_cost_eur.toFixed(4)}</span>
                </div>
              </div>
              <textarea
                value={result.caption}
                onChange={e => setResult({ ...result, caption: e.target.value })}
                style={{ ...input, minHeight: '140px', resize: 'vertical', lineHeight: '1.6' }}
              />
            </div>

            <div style={section}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Hashtags</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {result.hashtags.map((h, i) => (
                  <span key={i} style={{ padding: '4px 12px', background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: '20px', fontSize: '13px', color: '#8DB4A0' }}>
                    #{h.replace(/^#/, '')}
                  </span>
                ))}
              </div>
            </div>

            <div style={section}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>Image prompt</div>
              <textarea
                value={result.image_prompt}
                onChange={e => setResult({ ...result, image_prompt: e.target.value })}
                style={{ ...input, minHeight: '80px', resize: 'vertical', color: '#888', fontSize: '13px' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={handleGenerate} disabled={generating} style={{
                flex: 1, padding: '14px', background: 'transparent', color: '#888',
                border: '1px solid #2a2a2a', borderRadius: '8px', fontSize: '14px',
                cursor: generating ? 'not-allowed' : 'pointer',
              }}>
                Regenerate
              </button>
              <button onClick={handleSave} disabled={saving} style={{
                flex: 2, padding: '14px', background: '#f0ede6', color: '#0f0f0f',
                border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600',
                cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.5 : 1,
              }}>
                {saving ? 'Saving...' : 'Save as draft'}
              </button>
            </div>

          </div>
        )}
      </div>
    </div>
  )
}