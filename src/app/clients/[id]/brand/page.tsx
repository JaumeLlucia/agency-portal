'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'

const VOICE_OPTIONS = ['Professional', 'Friendly', 'Bold', 'Warm', 'Playful', 'Authoritative', 'Inspiring', 'Minimalist', 'Educational', 'Casual']
const VISUAL_STYLES = ['Clean & minimal', 'Bold & vibrant', 'Dark & moody', 'Natural & warm', 'Corporate & polished', 'Artistic & creative']
const IMAGE_LABELS = ['Logo', 'Product', 'Interior', 'Exterior', 'Team', 'Packaging', 'Campaign', 'Other']

export default function BrandProfilePage() {
  const params = useParams()
  const id = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [enriching, setEnriching] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [client, setClient] = useState<any>(null)

  // Brand visual assets state
  const [brandImages, setBrandImages] = useState<any[]>([])
  const [uploadingImage, setUploadingImage] = useState(false)
  const [selectedLabel, setSelectedLabel] = useState('Product')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [clientSubmission, setClientSubmission] = useState<any>(null)
  const [clientSubmittedAt, setClientSubmittedAt] = useState<string | null>(null)
  const [draftDismissed, setDraftDismissed] = useState(false)

  const [form, setForm] = useState({
    tagline: '',
    mission: '',
    target_audience: '',
    brand_voice: [] as string[],
    words_to_avoid: '',
    content_pillars: '',
    visual_style: '',
    primary_color: '#3C3C3C',
    secondary_color: '#ffffff',
    font_preference: '',
    cta_preferences: '',
    competitors: '',
    forbidden_topics: '',
    platform_notes: '',
    learned_preferences: '',
    last_learning_extraction: null as string | null,
    website_url: '',
    visual_brief: '',
    approved_count: 0,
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
          if (brand.client_submission) {
            setClientSubmission(brand.client_submission)
            setClientSubmittedAt(brand.client_submitted_at || null)
          }
          setForm({
            tagline: brand.tagline || '',
            mission: brand.mission || '',
            target_audience: brand.target_audience || '',
            brand_voice: brand.brand_voice || [],
            words_to_avoid: (brand.words_to_avoid || []).join(', '),
            content_pillars: (brand.content_pillars || []).join('\n'),
            visual_style: brand.visual_style || '',
            primary_color: brand.primary_color || '#3C3C3C',
            secondary_color: brand.secondary_color || '#ffffff',
            font_preference: brand.font_preference || '',
            cta_preferences: (brand.cta_preferences || []).join('\n'),
            competitors: (brand.competitors || []).join('\n'),
            forbidden_topics: (brand.forbidden_topics || []).join('\n'),
            platform_notes: brand.platform_notes || '',
            learned_preferences: brand.learned_preferences || '',
            last_learning_extraction: brand.last_learning_extraction || null,
            website_url: brand.website_url || '',
            visual_brief: brand.visual_brief || '',
            approved_count: brand.approved_count || 0,
          })
          setBrandImages(Array.isArray(brand.brand_images) ? brand.brand_images : [])
        }
      }
      setLoading(false)
    }
    load()
  }, [id])

  async function handleUploadBrandImage(file: File) {
    if (!file) return
    setUploadingImage(true)
    setError('')

    const formData = new FormData()
    formData.append('client_id', id)
    formData.append('label', selectedLabel)
    formData.append('file', file)

    const res = await fetch('/api/brand/upload-image', { method: 'POST', body: formData })
    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Upload failed')
    } else {
      setBrandImages(prev => [...prev, data.image])
      setSuccess(`${selectedLabel} uploaded and analyzed`)
      setTimeout(() => setSuccess(''), 3000)
    }
    setUploadingImage(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleDeleteBrandImage(imageId: string) {
    const res = await fetch('/api/brand/upload-image', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: id, image_id: imageId }),
    })
    if (res.ok) {
      setBrandImages(prev => prev.filter(img => img.id !== imageId))
    }
  }

  function toggleVoice(v: string) {
    setForm(prev => ({
      ...prev,
      brand_voice: prev.brand_voice.includes(v)
        ? prev.brand_voice.filter(x => x !== v)
        : prev.brand_voice.length < 3 ? [...prev.brand_voice, v] : prev.brand_voice,
    }))
  }

  function applyClientField(field: keyof typeof form, value: any) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function applyAllFromClient() {
    if (!clientSubmission) return
    setForm(prev => ({
      ...prev,
      tagline:         clientSubmission.tagline         || prev.tagline,
      mission:         clientSubmission.mission         || prev.mission,
      target_audience: clientSubmission.target_audience || prev.target_audience,
      brand_voice:     clientSubmission.brand_voice?.length ? clientSubmission.brand_voice : prev.brand_voice,
      content_pillars: clientSubmission.content_pillars?.length
        ? clientSubmission.content_pillars.join('\n')
        : prev.content_pillars,
      visual_style:    clientSubmission.visual_style    || prev.visual_style,
      primary_color:   clientSubmission.primary_color   || prev.primary_color,
      secondary_color: clientSubmission.secondary_color || prev.secondary_color,
      competitors:     clientSubmission.competitors     || prev.competitors,
      website_url:     clientSubmission.website         || prev.website_url,
    }))
    setSuccess('Client draft applied — review and save.')
    setTimeout(() => setSuccess(''), 3000)
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setSuccess('')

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
      website_url: form.website_url.trim().slice(0, 500),
      visual_brief: form.visual_brief.trim().slice(0, 5000),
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
      setSuccess('Profile saved')
      setTimeout(() => setSuccess(''), 2500)
    }
    setSaving(false)
  }

  async function handleEnrichFromWebsite() {
    if (!form.website_url.trim()) {
      setError('Enter a website URL first')
      return
    }
    setEnriching(true)
    setError('')
    setSuccess('')

    const res = await fetch('/api/brand/enrich-from-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: id, url: form.website_url.trim() }),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Enrichment failed')
    } else {
      // Reload brand profile to show updated fields
      const brandRes = await fetch(`/api/clients/${id}/brand`)
      const brandData = await brandRes.json()
      if (brandData.brand) {
        const b = brandData.brand
        setForm(prev => ({
          ...prev,
          tagline: b.tagline || prev.tagline,
          mission: b.mission || prev.mission,
          target_audience: b.target_audience || prev.target_audience,
          brand_voice: b.brand_voice?.length > 0 ? b.brand_voice : prev.brand_voice,
          content_pillars: b.content_pillars?.length > 0 ? b.content_pillars.join('\n') : prev.content_pillars,
          platform_notes: b.platform_notes || prev.platform_notes,
        }))
      }
      const updatedFields = data.fields_updated?.filter((f: string) => f !== 'website_url' && f !== 'updated_at')
      setSuccess(`Website analyzed. ${updatedFields?.length > 0 ? `Updated: ${updatedFields.join(', ')}` : 'Brand vocabulary added to notes.'}`)
      setTimeout(() => setSuccess(''), 5000)
    }
    setEnriching(false)
  }

  async function handleExtractLearnings() {
    setExtracting(true)
    setError('')
    setSuccess('')

    const res = await fetch('/api/brand/extract-learnings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: id, force: true }),
    })

    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'Extraction failed')
    } else if (data.skipped) {
      setError(data.reason)
    } else {
      setForm(prev => ({ ...prev, learned_preferences: data.learnings, last_learning_extraction: new Date().toISOString() }))
      setSuccess(`Learning extracted from ${data.items_analyzed} posts (${data.rejections_analyzed} rejections analyzed).`)
      setTimeout(() => setSuccess(''), 5000)
    }
    setExtracting(false)
  }

  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#F5F2EB',
    border: '1px solid #CEC8B5', borderRadius: '8px', color: '#3C3C3C',
    fontSize: '14px', boxSizing: 'border-box', outline: 'none',
    fontFamily: 'system-ui, sans-serif',
  }
  const label: React.CSSProperties = {
    fontSize: '11px', letterSpacing: '2px', color: '#6B7B84',
    textTransform: 'uppercase', marginBottom: '8px', display: 'block',
  }
  const section: React.CSSProperties = {
    background: '#ffffff', border: '1px solid #CEC8B5',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#6B7B84', fontSize: '14px' }}>Loading...</span>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #CEC8B5', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href="/dashboard" style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>← Dashboard</a>
          <span style={{ color: '#CEC8B5' }}>|</span>
          <a href={`/clients/${id}`} style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>{client?.name}</a>
          <span style={{ color: '#CEC8B5' }}>|</span>
          <span style={{ fontSize: '13px' }}>Brand profile</span>
          {form.approved_count > 0 && (
            <span style={{ fontSize: '11px', color: '#6B7B84' }}>· {form.approved_count} approved posts</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {success && <span style={{ fontSize: '13px', color: '#2D4530' }}>✓ {success}</span>}
          {error && <span style={{ fontSize: '13px', color: '#9b3b2f' }}>{error}</span>}
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '8px 20px', background: '#3C3C3C',
              color: '#F5F2EB', border: 'none',
              borderRadius: '8px', fontSize: '13px', fontWeight: '500',
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </div>

      <div style={{ maxWidth: '780px', margin: '0 auto', padding: '40px 24px' }}>

        <h1 style={{ fontSize: '22px', fontWeight: '400', marginBottom: '8px' }}>Brand profile</h1>
        <p style={{ fontSize: '13px', color: '#6B7B84', marginBottom: '32px' }}>
          The quality of every piece of content generated for this client depends on the completeness of this profile. Fill every section.
        </p>

        {/* ── CLIENT DRAFT ── */}
        {clientSubmission && !draftDismissed && (
          <div style={{ ...section, borderColor: '#E1DBC9', background: '#E1DBC9', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Client draft
                </div>
                <div style={{ fontSize: '12px', color: '#6B7B84' }}>
                  {client?.name} submitted their brand profile on{' '}
                  {clientSubmittedAt ? new Date(clientSubmittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'recently'}.
                  Review and apply below.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={applyAllFromClient} style={{
                  padding: '7px 14px', background: '#E1DBC9', border: '1px solid #6B7B84',
                  borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer',
                }}>
                  Apply all →
                </button>
                <button onClick={() => setDraftDismissed(true)} style={{
                  padding: '7px 10px', background: 'transparent', border: '1px solid #E1DBC9',
                  borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer',
                }}>
                  ✕
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {[
                { key: 'company_name', label: 'Company', value: clientSubmission.company_name },
                { key: 'website',      label: 'Website',  value: clientSubmission.website },
                { key: 'tagline',      label: 'Tagline',  value: clientSubmission.tagline },
                { key: 'visual_style', label: 'Style',    value: clientSubmission.visual_style },
              ].filter(f => f.value).map(f => (
                <div key={f.key} style={{ background: '#E1DBC9', borderRadius: '6px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '3px' }}>{f.label}</div>
                    <div style={{ fontSize: '13px', color: '#6B7B84' }}>{f.value}</div>
                  </div>
                  <button onClick={() => applyClientField(f.key === 'website' ? 'website_url' : f.key as any, f.value)} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              ))}
            </div>

            {clientSubmission.mission && (
              <div style={{ background: '#E1DBC9', borderRadius: '6px', padding: '12px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '4px' }}>Mission / what we do</div>
                    <div style={{ fontSize: '13px', color: '#6B7B84', lineHeight: '1.6' }}>{clientSubmission.mission}</div>
                  </div>
                  <button onClick={() => applyClientField('mission', clientSubmission.mission)} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              </div>
            )}

            {clientSubmission.target_audience && (
              <div style={{ background: '#E1DBC9', borderRadius: '6px', padding: '12px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '4px' }}>Target audience</div>
                    <div style={{ fontSize: '13px', color: '#6B7B84', lineHeight: '1.6' }}>{clientSubmission.target_audience}</div>
                  </div>
                  <button onClick={() => applyClientField('target_audience', clientSubmission.target_audience)} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              </div>
            )}

            {clientSubmission.brand_voice?.length > 0 && (
              <div style={{ background: '#E1DBC9', borderRadius: '6px', padding: '12px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '6px' }}>Brand voice</div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {clientSubmission.brand_voice.map((v: string) => (
                        <span key={v} style={{ padding: '3px 8px', background: '#E1DBC9', borderRadius: '12px', fontSize: '12px', color: '#6B7B84' }}>{v}</span>
                      ))}
                    </div>
                  </div>
                  <button onClick={() => applyClientField('brand_voice', clientSubmission.brand_voice)} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              </div>
            )}

            {clientSubmission.content_pillars?.length > 0 && (
              <div style={{ background: '#E1DBC9', borderRadius: '6px', padding: '12px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '6px' }}>Content pillars</div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {clientSubmission.content_pillars.map((p: string) => (
                        <span key={p} style={{ padding: '3px 8px', background: '#E1DBC9', borderRadius: '12px', fontSize: '12px', color: '#2D4530' }}>{p}</span>
                      ))}
                    </div>
                  </div>
                  <button onClick={() => applyClientField('content_pillars', clientSubmission.content_pillars.join('\n'))} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              </div>
            )}

            {(clientSubmission.primary_color || clientSubmission.secondary_color) && (
              <div style={{ background: '#E1DBC9', borderRadius: '6px', padding: '12px', marginTop: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase' }}>Brand colors</div>
                    {clientSubmission.primary_color && (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <div style={{ width: '18px', height: '18px', borderRadius: '3px', background: clientSubmission.primary_color, border: '1px solid #CEC8B5' }} />
                        <span style={{ fontSize: '12px', color: '#6B7B84' }}>{clientSubmission.primary_color}</span>
                      </div>
                    )}
                    {clientSubmission.secondary_color && (
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <div style={{ width: '18px', height: '18px', borderRadius: '3px', background: clientSubmission.secondary_color, border: '1px solid #CEC8B5' }} />
                        <span style={{ fontSize: '12px', color: '#6B7B84' }}>{clientSubmission.secondary_color}</span>
                      </div>
                    )}
                  </div>
                  <button onClick={() => {
                    if (clientSubmission.primary_color) applyClientField('primary_color', clientSubmission.primary_color)
                    if (clientSubmission.secondary_color) applyClientField('secondary_color', clientSubmission.secondary_color)
                  }} style={{
                    flexShrink: 0, padding: '4px 8px', background: 'transparent', border: '1px solid #E1DBC9',
                    borderRadius: '4px', color: '#6B7B84', fontSize: '11px', cursor: 'pointer',
                  }}>Apply</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── WEBSITE ENRICHMENT ── */}
        <div style={{ ...section, borderColor: '#E1DBC9' }}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#2D4530', textTransform: 'uppercase', marginBottom: '8px' }}>
            AI Brand Intelligence
          </div>
          <p style={{ fontSize: '13px', color: '#6B7B84', marginBottom: '16px', lineHeight: 1.6 }}>
            Enter the client's website URL. The system will analyze it and extract brand language, messaging, vocabulary, and content themes to pre-fill this profile.
          </p>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <input
              style={{ ...input, flex: 1 }}
              value={form.website_url}
              onChange={e => setForm(p => ({ ...p, website_url: e.target.value }))}
              placeholder="https://clientwebsite.com"
              type="url"
            />
            <button
              onClick={handleEnrichFromWebsite}
              disabled={enriching || !form.website_url.trim()}
              style={{
                padding: '10px 18px', background: enriching ? '#E1DBC9' : '#E1DBC9',
                border: '1px solid #2D4530', borderRadius: '8px',
                color: enriching ? '#6B7B84' : '#2D4530', fontSize: '13px',
                cursor: enriching || !form.website_url.trim() ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {enriching ? 'Analyzing...' : '✦ Enrich from website'}
            </button>
          </div>
          <p style={{ fontSize: '12px', color: '#6B7B84', margin: 0 }}>
            Writing rules are extracted automatically every 5 approvals, or manually from the <em>Learned writing rules</em> section below.
          </p>
        </div>

        {/* ── IDENTITY ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '20px' }}>Identity</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Tagline / one-liner</span>
            <input style={input} value={form.tagline} onChange={e => setForm(p => ({ ...p, tagline: e.target.value }))} placeholder="What the brand does in one sentence" />
          </div>

          <div>
            <span style={label}>Mission & values</span>
            <textarea style={{ ...input, minHeight: '80px', resize: 'vertical' as const }} value={form.mission} onChange={e => setForm(p => ({ ...p, mission: e.target.value }))} placeholder="What the brand stands for, its core values..." />
          </div>
        </div>

        {/* ── AUDIENCE ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '8px' }}>Target audience</div>
          <p style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '12px' }}>Be specific: demographics, pain points, desires, vocabulary they use. This is injected directly into every generation prompt.</p>
          <textarea style={{ ...input, minHeight: '100px', resize: 'vertical' as const }} value={form.target_audience} onChange={e => setForm(p => ({ ...p, target_audience: e.target.value }))} placeholder="e.g. Women 28-45 in Barcelona, professionals with disposable income who care about wellness but have no time. They value authenticity over perfection. They use phrases like 'sustainable', 'self-care', 'work-life balance'." />
        </div>

        {/* ── VOICE ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '20px' }}>Brand voice <span style={{ color: '#CEC8B5', letterSpacing: 0 }}>— pick up to 3</span></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
            {VOICE_OPTIONS.map(v => (
              <button
                key={v}
                onClick={() => toggleVoice(v)}
                style={{
                  padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                  border: form.brand_voice.includes(v) ? '1px solid #2D4530' : '1px solid #CEC8B5',
                  background: form.brand_voice.includes(v) ? '#E1DBC9' : 'transparent',
                  color: form.brand_voice.includes(v) ? '#2D4530' : '#6B7B84',
                  transition: 'all 0.15s',
                }}
              >
                {v}
              </button>
            ))}
          </div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Words to never use <span style={{ color: '#CEC8B5', textTransform: 'none', letterSpacing: 0 }}>comma separated</span></span>
            <input style={input} value={form.words_to_avoid} onChange={e => setForm(p => ({ ...p, words_to_avoid: e.target.value }))} placeholder="cheap, deal, discount, limited time, amazing, incredible..." />
          </div>

          <div>
            <span style={label}>Platform-specific tone notes</span>
            <textarea style={{ ...input, minHeight: '80px', resize: 'vertical' as const }} value={form.platform_notes} onChange={e => setForm(p => ({ ...p, platform_notes: e.target.value }))} placeholder="Instagram: lifestyle photography, personal storytelling. LinkedIn: thought leadership, industry insights. TikTok: behind-the-scenes, casual and raw." />
          </div>
        </div>

        {/* ── CONTENT PILLARS ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '8px' }}>Content pillars</div>
          <p style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '12px' }}>4–6 recurring themes. One per line. These define what this brand talks about and are used when generating the monthly calendar.</p>
          <textarea
            style={{ ...input, minHeight: '130px', resize: 'vertical' as const }}
            value={form.content_pillars}
            onChange={e => setForm(p => ({ ...p, content_pillars: e.target.value }))}
            placeholder="Educational tips&#10;Behind the scenes&#10;Client success stories&#10;Product showcases&#10;Industry news & commentary"
          />
        </div>

        {/* ── VISUAL IDENTITY ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '20px' }}>Visual identity</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Visual style</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {VISUAL_STYLES.map(s => (
                <button
                  key={s}
                  onClick={() => setForm(p => ({ ...p, visual_style: s }))}
                  style={{
                    padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                    border: form.visual_style === s ? '1px solid #5E4B3B' : '1px solid #CEC8B5',
                    background: form.visual_style === s ? '#E1DBC9' : 'transparent',
                    color: form.visual_style === s ? '#5E4B3B' : '#6B7B84',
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
                <input type="color" value={form.primary_color} onChange={e => setForm(p => ({ ...p, primary_color: e.target.value }))} style={{ width: '40px', height: '40px', border: '1px solid #CEC8B5', borderRadius: '6px', background: 'none', cursor: 'pointer' }} />
                <input style={{ ...input, flex: 1 }} value={form.primary_color} onChange={e => setForm(p => ({ ...p, primary_color: e.target.value }))} placeholder="#3C3C3C" />
              </div>
            </div>
            <div>
              <span style={label}>Secondary colour</span>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input type="color" value={form.secondary_color} onChange={e => setForm(p => ({ ...p, secondary_color: e.target.value }))} style={{ width: '40px', height: '40px', border: '1px solid #CEC8B5', borderRadius: '6px', background: 'none', cursor: 'pointer' }} />
                <input style={{ ...input, flex: 1 }} value={form.secondary_color} onChange={e => setForm(p => ({ ...p, secondary_color: e.target.value }))} placeholder="#ffffff" />
              </div>
            </div>
            <div>
              <span style={label}>Font / typography feel</span>
              <input style={input} value={form.font_preference} onChange={e => setForm(p => ({ ...p, font_preference: e.target.value }))} placeholder="Serif, geometric sans, handwritten..." />
            </div>
          </div>
        </div>

        {/* ── CTAs & LIMITS ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '20px' }}>CTAs & limits</div>

          <div style={{ marginBottom: '16px' }}>
            <span style={label}>Preferred CTAs <span style={{ color: '#CEC8B5', textTransform: 'none', letterSpacing: 0 }}>one per line</span></span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.cta_preferences}
              onChange={e => setForm(p => ({ ...p, cta_preferences: e.target.value }))}
              placeholder="Book a free consultation&#10;DM us for more info&#10;Link in bio&#10;Visit us at [address]"
            />
          </div>

          <div>
            <span style={label}>Forbidden topics / hard limits <span style={{ color: '#CEC8B5', textTransform: 'none', letterSpacing: 0 }}>one per line</span></span>
            <textarea
              style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
              value={form.forbidden_topics}
              onChange={e => setForm(p => ({ ...p, forbidden_topics: e.target.value }))}
              placeholder="Politics&#10;Competitor mentions&#10;Unverified health claims&#10;Pricing"
            />
          </div>
        </div>

        {/* ── COMPETITORS ── */}
        <div style={section}>
          <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '16px' }}>Competitor accounts for tone reference</div>
          <textarea
            style={{ ...input, minHeight: '80px', resize: 'vertical' as const }}
            value={form.competitors}
            onChange={e => setForm(p => ({ ...p, competitors: e.target.value }))}
            placeholder="@competitor1&#10;@competitor2&#10;(used for reference only — content is never copied)"
          />
        </div>

        {/* ── BRAND VISUAL ASSETS ── */}
        <div style={{ ...section, borderColor: '#E1DBC9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#5E4B3B', textTransform: 'uppercase' }}>
              Brand Visual Assets
            </div>
            <span style={{ fontSize: '11px', color: '#6B7B84' }}>Analyzed by AI · Used in every generation</span>
          </div>
          <p style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '16px', lineHeight: 1.6 }}>
            Upload logos, product photos, store interiors, or campaign imagery. Claude will analyze each image once and use the visual language to generate more accurate, on-brand content. When generating posts, these images are also sent directly to Claude so it can see the actual brand aesthetic.
          </p>

          {/* Upload controls */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' as const }}>
            <select
              value={selectedLabel}
              onChange={e => setSelectedLabel(e.target.value)}
              style={{
                padding: '8px 12px', background: '#F5F2EB', border: '1px solid #CEC8B5',
                borderRadius: '8px', color: '#3C3C3C', fontSize: '13px', cursor: 'pointer',
              }}
            >
              {IMAGE_LABELS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage}
              style={{
                padding: '8px 16px', background: uploadingImage ? '#E1DBC9' : '#E1DBC9',
                border: '1px solid #E1DBC9', borderRadius: '8px',
                color: uploadingImage ? '#6B7B84' : '#5E4B3B', fontSize: '13px',
                cursor: uploadingImage ? 'not-allowed' : 'pointer',
              }}
            >
              {uploadingImage ? 'Analyzing...' : '+ Upload image'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={e => {
                const f = e.target.files?.[0]
                if (f) handleUploadBrandImage(f)
              }}
            />
          </div>

          {/* Image grid */}
          {brandImages.length === 0 ? (
            <div style={{ padding: '20px', border: '1px dashed #CEC8B5', borderRadius: '8px', textAlign: 'center', color: '#6B7B84', fontSize: '13px' }}>
              No visual assets yet. Upload your first image to get started.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
              {brandImages.map((img: any) => (
                <div key={img.id} style={{ background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ position: 'relative' as const }}>
                    <img
                      src={img.url}
                      alt={img.label}
                      style={{ width: '100%', height: '140px', objectFit: 'cover' as const, display: 'block' }}
                    />
                    <button
                      onClick={() => handleDeleteBrandImage(img.id)}
                      style={{
                        position: 'absolute' as const, top: '6px', right: '6px',
                        background: 'rgba(0,0,0,0.7)', border: 'none', borderRadius: '4px',
                        color: '#5E4B3B', fontSize: '12px', cursor: 'pointer', padding: '2px 6px',
                        lineHeight: 1,
                      }}
                    >
                      ×
                    </button>
                    <span style={{
                      position: 'absolute' as const, bottom: '6px', left: '6px',
                      background: 'rgba(0,0,0,0.7)', borderRadius: '4px',
                      fontSize: '10px', color: '#5E4B3B', padding: '2px 6px',
                      letterSpacing: '1px', textTransform: 'uppercase' as const,
                    }}>
                      {img.label}
                    </span>
                  </div>
                  {img.analysis && (
                    <div style={{ padding: '8px 10px' }}>
                      <p style={{ fontSize: '11px', color: '#6B7B84', margin: 0, lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as any }}>
                        {img.analysis}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── VISUAL BRIEF ── */}
        <div style={{ ...section, borderColor: '#E1DBC9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#6B7B84', textTransform: 'uppercase' }}>
              Visual Brief — Photographic Art Direction
            </div>
            <span style={{ fontSize: '11px', color: '#6B7B84' }}>Injected into every image prompt</span>
          </div>
          <p style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '12px', lineHeight: 1.6 }}>
            Describe the brand's photographic identity in detail: hero visual elements, interior environment, signature lighting, color story in photography, what to always/never shoot. The more specific, the better the images. This overrides all automatic style inference.
          </p>
          <textarea
            style={{ ...input, minHeight: '220px', resize: 'vertical' as const, fontFamily: 'system-ui, sans-serif', lineHeight: 1.6 }}
            value={form.visual_brief}
            onChange={e => setForm(p => ({ ...p, visual_brief: e.target.value }))}
            placeholder={`Example for a pizzeria:\n\nHERO VISUAL ELEMENTS:\n1. The wood-fired oven — always glowing, always present\n2. Hands working the dough — action over still life\n3. The leopard-spotted cornicione — char marks are beauty\n\nLIGHTING SIGNATURE:\nMixed practical: cool industrial overhead + warm orange oven glow split-tone\n\nCOLOR STORY:\nDeep olive green (brand color) in aprons and signage. Cream from the dough. Char black. Amber fire.\n\nNEVER:\nPerfect symmetrical plating, white backgrounds, generic Italian clichés`}
          />
        </div>

        {/* ── LEARNED WRITING RULES — always visible, auto-populated ── */}
        <div style={{ ...section, borderColor: '#E1DBC9' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ fontSize: '12px', letterSpacing: '3px', color: '#2D4530', textTransform: 'uppercase' }}>
              Learned writing rules
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              {form.last_learning_extraction && (
                <span style={{ fontSize: '11px', color: '#6B7B84' }}>
                  Last run: {new Date(form.last_learning_extraction).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              )}
              <span style={{ fontSize: '11px', color: '#6B7B84' }}>Auto-extracted · injected into every generation prompt</span>
            </div>
          </div>

          {form.learned_preferences ? (
            <pre style={{ fontSize: '12px', color: '#5E4B3B', margin: '0 0 16px 0', whiteSpace: 'pre-wrap', lineHeight: 1.8, fontFamily: 'system-ui, sans-serif', background: '#F5F2EB', padding: '16px', borderRadius: '8px', border: '1px solid #CEC8B5' }}>
              {form.learned_preferences}
            </pre>
          ) : (
            <div style={{ padding: '20px', border: '1px dashed #E1DBC9', borderRadius: '8px', marginBottom: '16px', color: '#6B7B84', fontSize: '13px', lineHeight: 1.6 }}>
              No writing rules extracted yet. Once this client has 3+ approved or published posts, click the button below to run the Brand Intelligence Agent — it will analyze the approved content and extract specific, actionable writing rules that will be injected into every future generation prompt.
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={handleExtractLearnings}
              disabled={extracting || form.approved_count < 3}
              style={{
                padding: '8px 16px', background: extracting ? '#E1DBC9' : 'transparent',
                border: '1px solid #E1DBC9', borderRadius: '8px',
                color: extracting ? '#6B7B84' : form.approved_count < 3 ? '#6B7B84' : '#2D4530',
                fontSize: '12px',
                cursor: extracting || form.approved_count < 3 ? 'not-allowed' : 'pointer',
              }}
            >
              {extracting ? 'Extracting rules...' : form.learned_preferences ? '↺ Re-extract writing rules' : '✦ Extract writing rules now'}
            </button>
            {form.approved_count < 3 && (
              <span style={{ fontSize: '11px', color: '#6B7B84' }}>Need 3+ approved posts ({form.approved_count} so far)</span>
            )}
            {form.approved_count >= 3 && !form.learned_preferences && (
              <span style={{ fontSize: '11px', color: '#2D4530' }}>{form.approved_count} posts ready to analyze</span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px' }}>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              padding: '12px 28px', background: '#3C3C3C',
              color: '#F5F2EB', border: 'none',
              borderRadius: '8px', fontSize: '14px', fontWeight: '500',
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Save brand profile'}
          </button>
        </div>

      </div>
    </div>
  )
}