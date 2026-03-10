'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

const VOICE_OPTIONS = ['Professional', 'Friendly', 'Bold', 'Warm', 'Playful', 'Authoritative', 'Inspiring', 'Minimalist']
const VISUAL_STYLES = ['Clean & minimal', 'Bold & vibrant', 'Dark & moody', 'Natural & warm', 'Corporate & polished', 'Artistic & creative']

export default function BrandProfilePage() {
  const params = useParams()
  const router = useRouter()
  const id = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [client, setClient] = useState<any>(null)

  const [form, setForm] = useState({
    tagline: '',
    mission: '',
    target_audience: '',
    brand_voice: [] as string[],
    words_to_avoid: '',
    content_pillars: '',
    visual_style: '',
    primary_color: '#000000',
    secondary_color: '#ffffff',
    font_preference: '',
    cta_preferences: '',
    competitors: '',
    forbidden_topics: '',
    platform_notes: '',
    learned_preferences: '',
  })

  useEffect(() => {
    async function load() {
      const [clientRes, brandRes] = await Promise.all([
        fetch(`/api/clients/${id}`),
        fetch(`/api/clients/${id}/brand`),
      ])
      const clientData = await clientRes.json()
      setClient(clientData.client)

      if (brandRes.ok) {
        const { brand } = await brandRes.json()
        if (brand) {
          setForm({
            tagline: brand.tagline || '',
            mission: brand.mission || '',
            target_audience: brand.target_audience || '',
            brand_voice: brand.brand_voice || [],
            words_to_avoid: (brand.words_to_avoid || []).join(', '),
            content_pillars: (brand.content_pillars || []).join('\n'),
            visual_style: brand.visual_style || '',
            primary_color: brand.primary_color || '#000000',
            secondary_color: brand.secondary_color || '#ffffff',
            font_preference: brand.font_preference || '',
            cta_preferences: (brand.cta_preferences || []).join('\n'),
            competitors: (brand.competitors || []).join('\n'),
            forbidden_topics: (brand.forbidden_topics || []).join('\n'),
            platform_notes: brand.platform_notes || '',
            learned_preferences: brand.learned_preferences || '',
          })
        }
      }
      setLoading(false)
    }
    load()
  }, [id])

  function toggleVoice(v: string) {
    setForm(prev => ({
      ...prev,
      brand_voice: prev.brand_voice.includes(v)
        ? prev.brand_voice.filter(x => x !== v)
        : prev.brand_voice.length < 3 ? [...prev.brand_voice, v] : prev.brand_voice,
    }))
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setSuccess(false)

    const payload = {
      tagline: form.tagline.trim().slice(0, 200),
      mission: form.mission.trim().slice(0, 1000),
      target_audience: form.target_audience.trim().slice(0, 1000),
      brand_voice: form.brand_voice,
      words_to_avoid: form.words_to_avoid.split(',').map(s => s.trim()).filter(Boolean),
      content_pillars: form.content_pillars.split('\n').map(s => s.trim()).filter(Boolean),
      visual_style: form.visual_style,
      primary_color: form.primary_color,
      secondary_color: form.secondary_color,
      font_preference: form.font_preference.trim().slice(0, 100),
      cta_preferences: form.cta_preferences.split('\n').map(s => s.trim()).filter(Boolean),
      competitors: form.competitors.split('\n').map(s => s.trim()).filter(Boolean),
      forbidden_topics: form.forbidden_topics.split('\n').map(s => s.trim()).filter(Boolean),
      platform_notes: form.platform_notes.trim().slice(0, 2000),
    }

    const res = await fetch(`/api/clients/${id}/brand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Save failed')
    } else {
      setSuccess(true)
      setTimeout(() => setSuccess(false), 2500)
    }
    setSaving(false)
  }

  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px', color: '#f0ede6',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
    fontFamily: 'system-ui, sans-serif',
  }
  const label: React.CSSProperties = {
    fontSize: '11px', letterSpacing: '2px', color: '#555',
    textTransform: 'uppercase', marginBottom: '8px', display: 'block',
  }
  const section: React.CSSProperties = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#444', fontSize: '14px' }}>Loading...</span>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href="/dashboard" style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← Dashboard</a>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <a href={`/clients/${id}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>{client?.name}</a>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '13px' }}>Brand profile</span>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          style={{
            padding: '8px 20px', background: success ? '#3a5a3a' : '#f0ede6',
            color: success ? '#8DB4A0' : '#0f0f0f', border: 'none',
            borderRadius: '8px', fontSize: '13px', fontWeight: '500',
            cursor: saving ? 'not-allowed' : 'pointer', transition: 'all 0.2s',
          }}
        >
          {saving ? 'Saving...' : success ? 'Saved ✓' : 'Save profile'}
        </button>
      </div>

      <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 24px' }}>

        {error && (
          <div style={{ background: '#2a1a1a', border: '1px solid #5a2a2a', borderRadius: '8px', padding: '12px 16px', marginBottom: '24px', fontSize: '14px', color: '#e87461' }}>
            {error}
          </div>
        )}

        <h1 style={{ fontSize: '22px', fontWeight: '400', marginBottom: '32px' }}>Brand profile</h1>

        {/* Identity */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>Identity</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Tagline / one-liner</span>
            <input style={input} value={form.tagline} onChange={e => setForm(p => ({ ...p, tagline: e.target.value }))} placeholder="What the brand does in one sentence" />
          </div>

          <div>
            <span style={label}>Mission & values</span>
            <textarea style={{ ...input, minHeight: '80px', resize: 'vertical' as const }} value={form.mission} onChange={e => setForm(p => ({ ...p, mission: e.target.value }))} placeholder="What the brand stands for, its core values..." />
          </div>
        </div>

        {/* Audience */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>Target audience</div>
          <textarea style={{ ...input, minHeight: '100px', resize: 'vertical' as const }} value={form.target_audience} onChange={e => setForm(p => ({ ...p, target_audience: e.target.value }))} placeholder="Demographics, pain points, desires, vocabulary they use..." />
        </div>

        {/* Voice */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>Brand voice <span style={{ color: '#3a3a3a', letterSpacing: 0 }}>— pick up to 3</span></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
            {VOICE_OPTIONS.map(v => (
              <button
                key={v}
                onClick={() => toggleVoice(v)}
                style={{
                  padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                  border: form.brand_voice.includes(v) ? '1px solid #8DB4A0' : '1px solid #2a2a2a',
                  background: form.brand_voice.includes(v) ? '#1a2a1a' : 'transparent',
                  color: form.brand_voice.includes(v) ? '#8DB4A0' : '#666',
                  transition: 'all 0.15s',
                }}
              >
                {v}
              </button>
            ))}
          </div>

          <div>
            <span style={label}>Words to never use (comma separated)</span>
            <input style={input} value={form.words_to_avoid} onChange={e => setForm(p => ({ ...p, words_to_avoid: e.target.value }))} placeholder="cheap, deal, discount, limited time..." />
          </div>
        </div>

        {/* Content Pillars */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '8px' }}>Content pillars</div>
          <p style={{ fontSize: '13px', color: '#444', marginBottom: '12px' }}>4–6 recurring themes. One per line.</p>
          <textarea
            style={{ ...input, minHeight: '120px', resize: 'vertical' as const }}
            value={form.content_pillars}
            onChange={e => setForm(p => ({ ...p, content_pillars: e.target.value }))}
            placeholder="Educational tips&#10;Behind the scenes&#10;Client success stories&#10;Product showcases&#10;Industry news"
          />
        </div>

        {/* Visual */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>Visual identity</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Visual style</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {VISUAL_STYLES.map(s => (
                <button
                  key={s}
                  onClick={() => setForm(p => ({ ...p, visual_style: s }))}
                  style={{
                    padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                    border: form.visual_style === s ? '1px solid #C4956A' : '1px solid #2a2a2a',
                    background: form.visual_style === s ? '#2a1a0a' : 'transparent',
                    color: form.visual_style === s ? '#C4956A' : '#666',
                    transition: 'all 0.15s',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
            <div>
              <span style={label}>Primary colour</span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="color" value={form.primary_color} onChange={e => setForm(p => ({ ...p, primary_color: e.target.value }))} style={{ width: '40px', height: '40px', border: '1px solid #2a2a2a', borderRadius: '6px', background: 'none', cursor: 'pointer' }} />
                <input style={{ ...input, flex: 1 }} value={form.primary_color} onChange={e => setForm(p => ({ ...p, primary_color: e.target.value }))} placeholder="#000000" />
              </div>
            </div>
            <div>
              <span style={label}>Secondary colour</span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="color" value={form.secondary_color} onChange={e => setForm(p => ({ ...p, secondary_color: e.target.value }))} style={{ width: '40px', height: '40px', border: '1px solid #2a2a2a', borderRadius: '6px', background: 'none', cursor: 'pointer' }} />
                <input style={{ ...input, flex: 1 }} value={form.secondary_color} onChange={e => setForm(p => ({ ...p, secondary_color: e.target.value }))} placeholder="#ffffff" />
              </div>
            </div>
            <div>
              <span style={label}>Font preference</span>
              <input style={input} value={form.font_preference} onChange={e => setForm(p => ({ ...p, font_preference: e.target.value }))} placeholder="Serif, sans-serif, custom..." />
            </div>
          </div>
        </div>

        {/* CTAs & Limits */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>CTAs & limits</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Preferred CTAs (one per line)</span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.cta_preferences}
              onChange={e => setForm(p => ({ ...p, cta_preferences: e.target.value }))}
              placeholder="Book a free consultation&#10;DM us for more info&#10;Link in bio"
            />
          </div>

          <div>
            <span style={label}>Forbidden topics / hard limits (one per line)</span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.forbidden_topics}
              onChange={e => setForm(p => ({ ...p, forbidden_topics: e.target.value }))}
              placeholder="Politics&#10;Competitor mentions&#10;Pricing claims"
            />
          </div>
        </div>

        {/* Competitors & Platform */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' }}>Competitors & platforms</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Competitor accounts for tone reference (one per line)</span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.competitors}
              onChange={e => setForm(p => ({ ...p, competitors: e.target.value }))}
              placeholder="@competitor1&#10;@competitor2"
            />
          </div>

          <div>
            <span style={label}>Platform-specific notes</span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.platform_notes}
              onChange={e => setForm(p => ({ ...p, platform_notes: e.target.value }))}
              placeholder="Instagram: focus on lifestyle photography. LinkedIn: thought leadership only. TikTok: behind-the-scenes casual tone."
            />
          </div>
        </div>

        {/* Learned preferences (auto-populated, read-only preview) */}
        {form.learned_preferences && (
          <div style={{ ...section, borderColor: '#2a2a2a' }}>
            <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '12px' }}>Learned preferences <span style={{ color: '#3a3a3a', letterSpacing: 0, textTransform: 'none', fontSize: '11px' }}>— auto-extracted from approved content</span></div>
            <pre style={{ fontSize: '12px', color: '#555', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{form.learned_preferences}</pre>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px' }}>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '12px 28px', background: success ? '#3a5a3a' : '#f0ede6',
              color: success ? '#8DB4A0' : '#0f0f0f', border: 'none',
              borderRadius: '8px', fontSize: '14px', fontWeight: '500',
              cursor: saving ? 'not-allowed' : 'pointer', transition: 'all 0.2s',
            }}
          >
            {saving ? 'Saving...' : success ? 'Saved ✓' : 'Save brand profile'}
          </button>
        </div>

      </div>
    </div>
  )
}