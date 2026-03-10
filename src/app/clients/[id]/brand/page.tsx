'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'

const PLATFORMS = ['instagram', 'linkedin', 'facebook', 'tiktok', 'twitter']

const VOICE_OPTIONS = [
  'Professional', 'Friendly', 'Playful', 'Authoritative', 'Inspirational',
  'Educational', 'Conversational', 'Luxurious', 'Minimalist', 'Bold',
  'Empathetic', 'Humorous', 'Direct', 'Warm', 'Innovative',
]

const PILLAR_OPTIONS = [
  'Education', 'Behind the scenes', 'Promotions & offers', 'Customer stories',
  'Product showcase', 'Team & culture', 'Industry news', 'Tips & tricks',
  'Community', 'Events',
]

const CTA_OPTIONS = [
  'DM us', 'Link in bio', 'Book a call', 'Visit our website',
  'Call us', 'Comment below', 'Tag a friend', 'Save this post',
]

export default function BrandProfilePage() {
  const router = useRouter()
  const params = useParams()
  const clientId = params.id as string

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [clientName, setClientName] = useState('')

  const [form, setForm] = useState({
    tagline: '',
    target_audience: '',
    voice_adjectives: [] as string[],
    words_to_avoid: '',
    forbidden_topics: '',
    primary_color: '#000000',
    secondary_color: '#ffffff',
    accent_color: '#cccccc',
    visual_style: '',
    content_pillars: [] as string[],
    cta_preferences: [] as string[],
    competitor_handles: '',
    platforms: [] as { platform: string; handle: string; posts_per_week: number }[],
  })

  useEffect(() => {
    async function load() {
      setLoading(true)
      const res = await fetch(`/api/clients/${clientId}/brand`)
      const data = await res.json()
      if (data.client) setClientName(data.client.name)
      if (data.brand) {
        setForm({
          tagline: data.brand.tagline || '',
          target_audience: data.brand.target_audience || '',
          voice_adjectives: data.brand.voice_adjectives || [],
          words_to_avoid: (data.brand.words_to_avoid || []).join(', '),
          forbidden_topics: (data.brand.forbidden_topics || []).join(', '),
          primary_color: data.brand.primary_color || '#000000',
          secondary_color: data.brand.secondary_color || '#ffffff',
          accent_color: data.brand.accent_color || '#cccccc',
          visual_style: data.brand.visual_style || '',
          content_pillars: data.brand.content_pillars || [],
          cta_preferences: data.brand.cta_preferences || [],
          competitor_handles: (data.brand.competitor_handles || []).join(', '),
          platforms: data.brand.platforms || [],
        })
      }
      setLoading(false)
    }
    load()
  }, [clientId])

  function toggleItem(field: 'voice_adjectives' | 'content_pillars' | 'cta_preferences', value: string) {
    setForm(prev => {
      const arr = prev[field]
      return {
        ...prev,
        [field]: arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value],
      }
    })
  }

  function togglePlatform(platform: string) {
    setForm(prev => {
      const exists = prev.platforms.find(p => p.platform === platform)
      if (exists) {
        return { ...prev, platforms: prev.platforms.filter(p => p.platform !== platform) }
      }
      return { ...prev, platforms: [...prev.platforms, { platform, handle: '', posts_per_week: 3 }] }
    })
  }

  function updatePlatform(platform: string, field: 'handle' | 'posts_per_week', value: string | number) {
    setForm(prev => ({
      ...prev,
      platforms: prev.platforms.map(p =>
        p.platform === platform ? { ...p, [field]: value } : p
      ),
    }))
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setSuccess(false)

    const payload = {
      tagline: form.tagline.trim().slice(0, 300),
      target_audience: form.target_audience.trim().slice(0, 1000),
      voice_adjectives: form.voice_adjectives,
      words_to_avoid: form.words_to_avoid.split(',').map(s => s.trim()).filter(Boolean),
      forbidden_topics: form.forbidden_topics.split(',').map(s => s.trim()).filter(Boolean),
      primary_color: form.primary_color,
      secondary_color: form.secondary_color,
      accent_color: form.accent_color,
      visual_style: form.visual_style.trim().slice(0, 300),
      content_pillars: form.content_pillars,
      cta_preferences: form.cta_preferences,
      competitor_handles: form.competitor_handles.split(',').map(s => s.trim()).filter(Boolean),
      platforms: form.platforms,
    }

    const res = await fetch(`/api/clients/${clientId}/brand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Something went wrong.')
    } else {
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    }
    setSaving(false)
  }

  const inputStyle = {
    width: '100%',
    padding: '12px',
    background: '#111',
    border: '1px solid #2a2a2a',
    borderRadius: '8px',
    color: '#f0ede6',
    fontSize: '14px',
    boxSizing: 'border-box' as const,
    outline: 'none',
  }

  const labelStyle = {
    fontSize: '11px',
    letterSpacing: '2px',
    color: '#555',
    textTransform: 'uppercase' as const,
    marginBottom: '8px',
    display: 'block',
  }

  const sectionStyle = {
    background: '#141414',
    border: '1px solid #1e1e1e',
    borderRadius: '12px',
    padding: '28px',
    marginBottom: '20px',
  }

  const chipStyle = (active: boolean, color = '#8DB4A0') => ({
    padding: '8px 16px',
    borderRadius: '6px',
    border: `1px solid ${active ? color : '#2a2a2a'}`,
    background: active ? `${color}22` : '#111',
    color: active ? color : '#555',
    cursor: 'pointer' as const,
    fontSize: '13px',
    transition: 'all 0.1s',
  })

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#444', fontSize: '14px' }}>Loading...</div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6' }}>

      {/* Top bar */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '20px 40px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, background: '#0f0f0f', zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '14px', textDecoration: 'none' }}>← {clientName}</a>
          <span style={{ color: '#2a2a2a' }}>/</span>
          <span style={{ fontSize: '14px', color: '#f0ede6' }}>Brand Profile</span>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#8DB4A0' }}>✓ Saved</span>}
          {error && <span style={{ fontSize: '13px', color: '#e87461' }}>{error}</span>}
          <button onClick={handleSave} disabled={saving} style={{
            padding: '10px 24px', background: '#f0ede6', color: '#0f0f0f',
            border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600',
            cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.5 : 1,
          }}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Identity */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '24px', letterSpacing: '1px', textTransform: 'uppercase' }}>
            Identity
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={labelStyle}>Tagline</label>
              <input type="text" value={form.tagline} maxLength={300}
                onChange={e => setForm(p => ({ ...p, tagline: e.target.value }))}
                placeholder="e.g. Fresh food, honest prices" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Target audience</label>
              <textarea value={form.target_audience} maxLength={1000}
                onChange={e => setForm(p => ({ ...p, target_audience: e.target.value }))}
                placeholder="e.g. Working professionals aged 28–45 in Barcelona who care about healthy eating but have limited time"
                style={{ ...inputStyle, minHeight: '90px', resize: 'vertical' }} />
            </div>
          </div>
        </div>

        {/* Voice */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '24px', letterSpacing: '1px', textTransform: 'uppercase' }}>
            Voice & Tone
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={labelStyle}>Brand voice (pick up to 4)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {VOICE_OPTIONS.map(v => (
                  <button key={v} onClick={() => toggleItem('voice_adjectives', v)}
                    style={chipStyle(form.voice_adjectives.includes(v))}>
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Words to avoid <span style={{ color: '#333' }}>(comma separated)</span></label>
              <input type="text" value={form.words_to_avoid} maxLength={500}
                onChange={e => setForm(p => ({ ...p, words_to_avoid: e.target.value }))}
                placeholder="e.g. cheap, discount, best-in-class" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Forbidden topics <span style={{ color: '#333' }}>(comma separated)</span></label>
              <input type="text" value={form.forbidden_topics} maxLength={500}
                onChange={e => setForm(p => ({ ...p, forbidden_topics: e.target.value }))}
                placeholder="e.g. politics, competitors, pricing" style={inputStyle} />
            </div>
          </div>
        </div>

        {/* Visual identity */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '24px', letterSpacing: '1px', textTransform: 'uppercase' }}>
            Visual Identity
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
              {[
                { label: 'Primary colour', field: 'primary_color' as const },
                { label: 'Secondary colour', field: 'secondary_color' as const },
                { label: 'Accent colour', field: 'accent_color' as const },
              ].map(({ label, field }) => (
                <div key={field}>
                  <label style={labelStyle}>{label}</label>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <input type="color" value={form[field]}
                      onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
                      style={{ width: '44px', height: '44px', border: '1px solid #2a2a2a', borderRadius: '8px', background: 'none', cursor: 'pointer', padding: '2px' }} />
                    <input type="text" value={form[field]} maxLength={7}
                      onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
                      style={{ ...inputStyle, fontFamily: 'monospace', fontSize: '13px' }} />
                  </div>
                </div>
              ))}
            </div>
            <div>
              <label style={labelStyle}>Visual style</label>
              <input type="text" value={form.visual_style} maxLength={300}
                onChange={e => setForm(p => ({ ...p, visual_style: e.target.value }))}
                placeholder="e.g. Clean minimalist, warm earthy tones, lifestyle photography" style={inputStyle} />
            </div>
          </div>
        </div>

        {/* Content strategy */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '24px', letterSpacing: '1px', textTransform: 'uppercase' }}>
            Content Strategy
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div>
              <label style={labelStyle}>Content pillars (pick 3–5)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {PILLAR_OPTIONS.map(p => (
                  <button key={p} onClick={() => toggleItem('content_pillars', p)}
                    style={chipStyle(form.content_pillars.includes(p), '#8AA8D4')}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Preferred CTAs</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {CTA_OPTIONS.map(cta => (
                  <button key={cta} onClick={() => toggleItem('cta_preferences', cta)}
                    style={chipStyle(form.cta_preferences.includes(cta), '#C4956A')}>
                    {cta}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Competitor handles <span style={{ color: '#333' }}>(comma separated)</span></label>
              <input type="text" value={form.competitor_handles} maxLength={500}
                onChange={e => setForm(p => ({ ...p, competitor_handles: e.target.value }))}
                placeholder="e.g. @competitorA, @competitorB" style={inputStyle} />
            </div>
          </div>
        </div>

        {/* Platforms */}
        <div style={sectionStyle}>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '24px', letterSpacing: '1px', textTransform: 'uppercase' }}>
            Platforms
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
            {PLATFORMS.map(platform => (
              <button key={platform} onClick={() => togglePlatform(platform)}
                style={chipStyle(!!form.platforms.find(p => p.platform === platform))}>
                {platform}
              </button>
            ))}
          </div>
          {form.platforms.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {form.platforms.map(p => (
                <div key={p.platform} style={{
                  display: 'grid', gridTemplateColumns: '120px 1fr 140px',
                  gap: '12px', alignItems: 'center',
                  background: '#1a1a1a', borderRadius: '8px', padding: '14px 16px',
                }}>
                  <span style={{ fontSize: '13px', color: '#888', textTransform: 'capitalize' }}>{p.platform}</span>
                  <input type="text" value={p.handle} maxLength={100}
                    onChange={e => updatePlatform(p.platform, 'handle', e.target.value)}
                    placeholder="@handle" style={{ ...inputStyle, margin: 0 }} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input type="number" value={p.posts_per_week} min={1} max={14}
                      onChange={e => updatePlatform(p.platform, 'posts_per_week', parseInt(e.target.value) || 1)}
                      style={{ ...inputStyle, margin: 0, width: '60px', textAlign: 'center' }} />
                    <span style={{ fontSize: '11px', color: '#444', whiteSpace: 'nowrap' }}>posts/wk</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save button bottom */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <a href={`/clients/${clientId}`} style={{
            padding: '12px 24px', color: '#555', textDecoration: 'none',
            border: '1px solid #2a2a2a', borderRadius: '8px', fontSize: '14px',
          }}>
            Cancel
          </a>
          <button onClick={handleSave} disabled={saving} style={{
            padding: '12px 32px', background: '#f0ede6', color: '#0f0f0f',
            border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: '600',
            cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.5 : 1,
          }}>
            {saving ? 'Saving...' : 'Save brand profile'}
          </button>
        </div>

      </div>
    </div>
  )
}