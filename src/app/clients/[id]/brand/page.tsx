'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'

const VOICE_OPTIONS  = ['Professional', 'Friendly', 'Bold', 'Warm', 'Playful', 'Authoritative', 'Inspiring', 'Casual', 'Expert', 'Minimalist']
const VISUAL_STYLES  = ['Clean & minimal', 'Bold & vibrant', 'Dark & moody', 'Natural & warm', 'Corporate & polished', 'Artistic & creative']

type Tab = 'profile' | 'briefing' | 'learning'

const s = {
  page:    { minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' } as React.CSSProperties,
  topbar:  { borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' } as React.CSSProperties,
  card:    { background: '#141414', border: '1px solid #1e1e1e', borderRadius: '12px', padding: '24px', marginBottom: '16px' } as React.CSSProperties,
  input:   { width: '100%', padding: '10px 12px', background: '#111', border: '1px solid #2a2a2a', borderRadius: '8px', color: '#f0ede6', fontSize: '14px', boxSizing: 'border-box', outline: 'none', fontFamily: 'system-ui, sans-serif' } as React.CSSProperties,
  label:   { fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '8px', display: 'block' } as React.CSSProperties,
  section: { fontSize: '12px', letterSpacing: '3px', color: '#444', textTransform: 'uppercase', marginBottom: '20px' } as React.CSSProperties,
  btn:     { padding: '10px 24px', background: '#f0ede6', color: '#0f0f0f', border: 'none', borderRadius: '8px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' } as React.CSSProperties,
  btnGhost:{ padding: '10px 20px', background: 'transparent', color: '#555', border: '1px solid #2a2a2a', borderRadius: '8px', fontSize: '13px', cursor: 'pointer' } as React.CSSProperties,
}

export default function BrandProfilePage() {
  const params = useParams()
  const id     = params.id as string

  const [loading,         setLoading]         = useState(true)
  const [saving,          setSaving]           = useState(false)
  const [saveSuccess,     setSaveSuccess]      = useState(false)
  const [tab,             setTab]              = useState<Tab>('profile')
  const [client,          setClient]           = useState<any>(null)
  const [error,           setError]            = useState('')

  // briefing tab
  const [rawNotes,        setRawNotes]         = useState('')
  const [extracting,      setExtracting]       = useState(false)
  const [extracted,       setExtracted]        = useState<any>(null)
  const [briefingMsg,     setBriefingMsg]      = useState('')

  // learning tab
  const [analyzingPrefs,  setAnalyzingPrefs]   = useState(false)
  const [prefsMsg,        setPrefsMsg]         = useState('')

  const [form, setForm] = useState({
    tagline:             '',
    mission:             '',
    target_audience:     '',
    brand_voice:         [] as string[],
    words_to_avoid:      '',
    content_pillars:     '',
    visual_style:        '',
    primary_color:       '#000000',
    secondary_color:     '#ffffff',
    font_preference:     '',
    cta_preferences:     '',
    competitors:         '',
    forbidden_topics:    '',
    platform_notes:      '',
    learned_preferences: '',
  })

  useEffect(() => {
    async function load() {
      const [cr, br] = await Promise.all([
        fetch(`/api/clients/${id}`),
        fetch(`/api/clients/${id}/brand`),
      ])
      const cd = await cr.json()
      setClient(cd.client)
      if (br.ok) {
        const { brand } = await br.json()
        if (brand) fillForm(brand)
      }
      setLoading(false)
    }
    load()
  }, [id])

  function fillForm(b: any) {
    setForm({
      tagline:             b.tagline             || '',
      mission:             b.mission             || '',
      target_audience:     b.target_audience     || '',
      brand_voice:         Array.isArray(b.brand_voice) ? b.brand_voice : [],
      words_to_avoid:      Array.isArray(b.words_to_avoid)  ? b.words_to_avoid.join(', ')  : (b.words_to_avoid || ''),
      content_pillars:     Array.isArray(b.content_pillars) ? b.content_pillars.join('\n') : (b.content_pillars || ''),
      visual_style:        b.visual_style        || '',
      primary_color:       b.primary_color       || '#000000',
      secondary_color:     b.secondary_color     || '#ffffff',
      font_preference:     b.font_preference     || '',
      cta_preferences:     Array.isArray(b.cta_preferences) ? b.cta_preferences.join('\n') : (b.cta_preferences || ''),
      competitors:         Array.isArray(b.competitors)      ? b.competitors.join('\n')     : (b.competitors || ''),
      forbidden_topics:    Array.isArray(b.forbidden_topics) ? b.forbidden_topics.join('\n'): (b.forbidden_topics || ''),
      platform_notes:      b.platform_notes      || '',
      learned_preferences: b.learned_preferences || '',
    })
  }

  function set(field: string, value: any) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function toggleVoice(v: string) {
    setForm(prev => {
      const has = prev.brand_voice.includes(v)
      if (has) return { ...prev, brand_voice: prev.brand_voice.filter(x => x !== v) }
      if (prev.brand_voice.length >= 3) return prev
      return { ...prev, brand_voice: [...prev.brand_voice, v] }
    })
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setSaveSuccess(false)
    const payload = {
      tagline:          form.tagline.trim().slice(0, 200),
      mission:          form.mission.trim().slice(0, 1000),
      target_audience:  form.target_audience.trim().slice(0, 1000),
      brand_voice:      form.brand_voice,
      words_to_avoid:   form.words_to_avoid.split(',').map(s => s.trim()).filter(Boolean),
      content_pillars:  form.content_pillars.split('\n').map(s => s.trim()).filter(Boolean),
      visual_style:     form.visual_style,
      primary_color:    form.primary_color,
      secondary_color:  form.secondary_color,
      font_preference:  form.font_preference.trim().slice(0, 100),
      cta_preferences:  form.cta_preferences.split('\n').map(s => s.trim()).filter(Boolean),
      competitors:      form.competitors.split('\n').map(s => s.trim()).filter(Boolean),
      forbidden_topics: form.forbidden_topics.split('\n').map(s => s.trim()).filter(Boolean),
      platform_notes:   form.platform_notes.trim().slice(0, 2000),
    }
    const res  = await fetch(`/api/clients/${id}/brand`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const data = await res.json()
    if (!res.ok) { setError(data.error || 'Save failed') }
    else { setSaveSuccess(true); setTimeout(() => setSaveSuccess(false), 2500) }
    setSaving(false)
  }

  async function handleExtract() {
    if (rawNotes.trim().length < 50) return
    setExtracting(true)
    setExtracted(null)
    setBriefingMsg('')
    const res  = await fetch('/api/brand/briefing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: id, raw_notes: rawNotes }) })
    const data = await res.json()
    if (!res.ok) setBriefingMsg(data.error || 'Extraction failed')
    else setExtracted(data.profile)
    setExtracting(false)
  }

  function applyExtraction() {
    if (!extracted) return
    const e = extracted
    setForm(prev => ({
      ...prev,
      tagline:          e.tagline          || prev.tagline,
      mission:          e.mission          || prev.mission,
      target_audience:  e.target_audience  || prev.target_audience,
      brand_voice:      Array.isArray(e.brand_voice) && e.brand_voice.length
                          ? e.brand_voice.map((v: string) => VOICE_OPTIONS.find(o => o.toLowerCase() === v.toLowerCase()) || v).slice(0, 3)
                          : prev.brand_voice,
      words_to_avoid:   Array.isArray(e.words_to_avoid)  && e.words_to_avoid.length  ? e.words_to_avoid.join(', ')  : prev.words_to_avoid,
      content_pillars:  Array.isArray(e.content_pillars) && e.content_pillars.length ? e.content_pillars.join('\n') : prev.content_pillars,
      visual_style:     e.visual_style     || prev.visual_style,
      primary_color:    e.primary_color    || prev.primary_color,
      secondary_color:  e.secondary_color  || prev.secondary_color,
      cta_preferences:  e.cta_preferences  || prev.cta_preferences,
      competitors:      Array.isArray(e.competitors)     && e.competitors.length     ? e.competitors.join('\n')     : prev.competitors,
      forbidden_topics: Array.isArray(e.forbidden_topics)&& e.forbidden_topics.length? e.forbidden_topics.join('\n'): prev.forbidden_topics,
      platform_notes:   e.platform_notes   || prev.platform_notes,
    }))
    setExtracted(null)
    setRawNotes('')
    setTab('profile')
    setBriefingMsg('Applied — review below then save.')
  }

  async function handleExtractPrefs() {
    setAnalyzingPrefs(true)
    setPrefsMsg('')
    const res  = await fetch('/api/brand/extract-preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: id }) })
    const data = await res.json()
    if (data.skipped) {
      setPrefsMsg(data.reason)
    } else if (!res.ok) {
      setPrefsMsg(data.error || 'Failed')
    } else {
      setPrefsMsg(data.learned_preferences)
      set('learned_preferences', data.learned_preferences)
    }
    setAnalyzingPrefs(false)
  }

  if (loading) return (
    <div style={{ ...s.page, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#444' }}>Loading...</span>
    </div>
  )

  return (
    <div style={s.page}>

      {/* Top bar */}
      <div style={s.topbar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href={`/clients/${id}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>← {client?.name}</a>
          <span style={{ color: '#2a2a2a' }}>|</span>
          <span style={{ fontSize: '13px' }}>Brand profile</span>
        </div>
        {tab === 'profile' && (
          <button onClick={handleSave} disabled={saving} style={{ ...s.btn, background: saveSuccess ? '#3a5a3a' : '#f0ede6', color: saveSuccess ? '#8DB4A0' : '#0f0f0f', opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Saving...' : saveSuccess ? 'Saved ✓' : 'Save profile'}
          </button>
        )}
      </div>

      <div style={{ maxWidth: '780px', margin: '0 auto', padding: '32px 24px' }}>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '32px', background: '#111', padding: '4px', borderRadius: '10px', border: '1px solid #1e1e1e', width: 'fit-content' }}>
          {(['profile', 'briefing', 'learning'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '7px 20px', borderRadius: '7px', fontSize: '13px', cursor: 'pointer',
              border: 'none', transition: 'all 0.15s', textTransform: 'capitalize',
              background: tab === t ? '#f0ede6' : 'transparent',
              color:      tab === t ? '#0f0f0f'  : '#555',
              fontWeight: tab === t ? '500' : '400',
            }}>
              {t}
            </button>
          ))}
        </div>

        {error && <div style={{ background: '#2a1a1a', border: '1px solid #5a2a2a', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', fontSize: '14px', color: '#e87461' }}>{error}</div>}
        {briefingMsg && tab === 'profile' && <div style={{ background: '#1a2a1a', border: '1px solid #3a5a3a', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: '#8DB4A0' }}>{briefingMsg}</div>}

        {/* ── PROFILE TAB ───────────────────────────────────────────── */}
        {tab === 'profile' && (
          <>
            {/* Identity */}
            <div style={s.card}>
              <div style={s.section}>Identity</div>
              <div style={{ marginBottom: '16px' }}>
                <span style={s.label}>Tagline / one-liner</span>
                <input style={s.input} value={form.tagline} onChange={e => set('tagline', e.target.value)} placeholder="What the brand does in one sentence" />
              </div>
              <div>
                <span style={s.label}>Mission & values</span>
                <textarea style={{ ...s.input, minHeight: '80px', resize: 'vertical' }} value={form.mission} onChange={e => set('mission', e.target.value)} placeholder="What the brand stands for and its core values..." />
              </div>
            </div>

            {/* Audience */}
            <div style={s.card}>
              <div style={s.section}>Target audience</div>
              <textarea style={{ ...s.input, minHeight: '100px', resize: 'vertical' }} value={form.target_audience} onChange={e => set('target_audience', e.target.value)} placeholder="Who they are, pain points, desires, the vocabulary they use..." />
            </div>

            {/* Voice */}
            <div style={s.card}>
              <div style={s.section}>Brand voice — <span style={{ textTransform: 'none', letterSpacing: 0, color: '#3a3a3a' }}>pick up to 3</span></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
                {VOICE_OPTIONS.map(v => (
                  <button key={v} onClick={() => toggleVoice(v)} style={{
                    padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                    border:      form.brand_voice.includes(v) ? '1px solid #8DB4A0' : '1px solid #2a2a2a',
                    background:  form.brand_voice.includes(v) ? '#1a2a1a' : 'transparent',
                    color:       form.brand_voice.includes(v) ? '#8DB4A0' : '#666',
                  }}>
                    {v}
                  </button>
                ))}
              </div>
              <span style={s.label}>Words to never use (comma separated)</span>
              <input style={s.input} value={form.words_to_avoid} onChange={e => set('words_to_avoid', e.target.value)} placeholder="cheap, deal, discount, limited time..." />
            </div>

            {/* Content pillars */}
            <div style={s.card}>
              <div style={s.section}>Content pillars</div>
              <p style={{ fontSize: '13px', color: '#444', marginBottom: '12px' }}>4–6 themes. One per line.</p>
              <textarea style={{ ...s.input, minHeight: '120px', resize: 'vertical' }} value={form.content_pillars} onChange={e => set('content_pillars', e.target.value)} placeholder={'Educational tips\nBehind the scenes\nClient success stories\nProduct showcases'} />
            </div>

            {/* CTA */}
            <div style={s.card}>
              <div style={s.section}>CTA preferences</div>
              <textarea style={{ ...s.input, minHeight: '70px', resize: 'vertical' }} value={form.cta_preferences} onChange={e => set('cta_preferences', e.target.value)} placeholder={'Save this for later\nBook a free call\nFollow for daily tips'} />
            </div>

            {/* Visual */}
            <div style={s.card}>
              <div style={s.section}>Visual identity</div>
              <div style={{ marginBottom: '16px' }}>
                <span style={s.label}>Visual style</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {VISUAL_STYLES.map(v => (
                    <button key={v} onClick={() => set('visual_style', v)} style={{
                      padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer',
                      border:     form.visual_style === v ? '1px solid #C4956A' : '1px solid #2a2a2a',
                      background: form.visual_style === v ? '#2a1a0a' : 'transparent',
                      color:      form.visual_style === v ? '#C4956A' : '#666',
                    }}>
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                {[
                  { label: 'Primary colour',   field: 'primary_color',   val: form.primary_color },
                  { label: 'Secondary colour',  field: 'secondary_color', val: form.secondary_color },
                ].map(({ label, field, val }) => (
                  <div key={field}>
                    <span style={s.label}>{label}</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input type="color" value={val} onChange={e => set(field, e.target.value)} style={{ width: '40px', height: '36px', border: '1px solid #2a2a2a', borderRadius: '6px', background: '#111', cursor: 'pointer', padding: '2px' }} />
                      <input style={{ ...s.input, flex: 1 }} value={val} onChange={e => set(field, e.target.value)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Hard limits */}
            <div style={s.card}>
              <div style={s.section}>Hard limits</div>
              <span style={s.label}>Topics to never mention (one per line)</span>
              <textarea style={{ ...s.input, minHeight: '80px', resize: 'vertical' }} value={form.forbidden_topics} onChange={e => set('forbidden_topics', e.target.value)} placeholder={'Politics\nCompetitor mentions\nPricing claims'} />
            </div>

            {/* Competitors & platforms */}
            <div style={s.card}>
              <div style={s.section}>Competitors & platforms</div>
              <div style={{ marginBottom: '16px' }}>
                <span style={s.label}>Competitor accounts for tone reference (one per line)</span>
                <textarea style={{ ...s.input, minHeight: '70px', resize: 'vertical' }} value={form.competitors} onChange={e => set('competitors', e.target.value)} placeholder={'@competitor1\n@competitor2'} />
              </div>
              <span style={s.label}>Platform-specific notes</span>
              <textarea style={{ ...s.input, minHeight: '70px', resize: 'vertical' }} value={form.platform_notes} onChange={e => set('platform_notes', e.target.value)} placeholder="Instagram: lifestyle photography. LinkedIn: thought leadership. TikTok: casual behind-the-scenes." />
            </div>

            {/* Learned preferences — read-only */}
            {form.learned_preferences && (
              <div style={{ ...s.card, borderColor: '#2a2a2a' }}>
                <div style={s.section}>
                  Learned preferences
                  <span style={{ textTransform: 'none', letterSpacing: 0, fontSize: '11px', color: '#3a3a3a' }}> — auto-extracted from approvals</span>
                </div>
                <pre style={{ fontSize: '12px', color: '#555', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{form.learned_preferences}</pre>
              </div>
            )}
          </>
        )}

        {/* ── BRIEFING TAB ──────────────────────────────────────────── */}
        {tab === 'briefing' && (
          <>
            <div style={s.card}>
              <div style={s.section}>AI briefing extraction</div>
              <p style={{ fontSize: '13px', color: '#555', marginBottom: '20px', lineHeight: 1.6 }}>
                Paste raw notes from the onboarding call. Claude extracts a structured brand profile. You review and apply it — nothing saves until you confirm.
              </p>
              <textarea
                style={{ ...s.input, minHeight: '300px', resize: 'vertical', lineHeight: 1.6 }}
                value={rawNotes}
                onChange={e => setRawNotes(e.target.value)}
                placeholder={'Paste free-form notes here.\n\nInclude anything you heard:\n- What the brand does and who for\n- How they want to sound\n- Topics they love or hate\n- Visual references\n- Competitor names\n- Specific CTAs they mentioned\n- Platform priorities\n\nNo formatting needed.'}
              />
              <div style={{ marginTop: '16px', display: 'flex', gap: '12px', alignItems: 'center' }}>
                <button
                  onClick={handleExtract}
                  disabled={extracting || rawNotes.trim().length < 50}
                  style={{ ...s.btn, opacity: extracting || rawNotes.trim().length < 50 ? 0.5 : 1, cursor: extracting || rawNotes.trim().length < 50 ? 'not-allowed' : 'pointer' }}
                >
                  {extracting ? 'Extracting...' : '→ Extract with AI'}
                </button>
                {rawNotes.trim().length > 0 && rawNotes.trim().length < 50 && (
                  <span style={{ fontSize: '12px', color: '#555' }}>Add more detail</span>
                )}
              </div>
              {briefingMsg && !extracted && (
                <p style={{ marginTop: '12px', fontSize: '13px', color: '#e87461' }}>{briefingMsg}</p>
              )}
            </div>

            {extracted && (
              <div style={{ ...s.card, borderColor: '#3a5a3a' }}>
                <div style={{ ...s.section, color: '#8DB4A0' }}>Extraction result — review before applying</div>
                {[
                  ['Tagline',         extracted.tagline],
                  ['Mission',         extracted.mission],
                  ['Target audience', extracted.target_audience],
                  ['Brand voice',     Array.isArray(extracted.brand_voice) ? extracted.brand_voice.join(', ') : extracted.brand_voice],
                  ['Content pillars', Array.isArray(extracted.content_pillars) ? extracted.content_pillars.join(' · ') : extracted.content_pillars],
                  ['Words to avoid',  Array.isArray(extracted.words_to_avoid) ? extracted.words_to_avoid.join(', ') : extracted.words_to_avoid],
                  ['Forbidden',       Array.isArray(extracted.forbidden_topics) ? extracted.forbidden_topics.join(', ') : extracted.forbidden_topics],
                  ['CTA prefs',       extracted.cta_preferences],
                  ['Visual style',    extracted.visual_style],
                  ['Primary colour',  extracted.primary_color],
                  ['Competitors',     Array.isArray(extracted.competitors) ? extracted.competitors.join(', ') : extracted.competitors],
                  ['Platform notes',  extracted.platform_notes],
                  ['Extra notes',     extracted.extraction_notes],
                ].filter(([, v]) => v).map(([label, value]) => (
                  <div key={label as string} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '12px', marginBottom: '10px', alignItems: 'start' }}>
                    <span style={{ fontSize: '11px', color: '#444', textTransform: 'uppercase', letterSpacing: '1px' }}>{label}</span>
                    <span style={{ fontSize: '13px', color: '#888', lineHeight: 1.5 }}>{value}</span>
                  </div>
                ))}
                <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid #1e1e1e', display: 'flex', gap: '12px' }}>
                  <button onClick={applyExtraction} style={s.btn}>Apply to profile →</button>
                  <button onClick={() => { setExtracted(null); setRawNotes('') }} style={s.btnGhost}>Discard</button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ── LEARNING TAB ──────────────────────────────────────────── */}
        {tab === 'learning' && (
          <>
            <div style={s.card}>
              <div style={s.section}>Learning loop</div>
              <p style={{ fontSize: '13px', color: '#555', marginBottom: '12px', lineHeight: 1.6 }}>
                Claude analyses the approved content history for this client and extracts implicit preferences — patterns visible in what gets approved or revised. These rules inject into every future generation prompt automatically.
              </p>
              <p style={{ fontSize: '12px', color: '#444', marginBottom: '24px' }}>Requires at least 8 approved posts. The more, the more accurate.</p>
              <button
                onClick={handleExtractPrefs}
                disabled={analyzingPrefs}
                style={{ ...s.btn, opacity: analyzingPrefs ? 0.5 : 1, cursor: analyzingPrefs ? 'not-allowed' : 'pointer' }}
              >
                {analyzingPrefs ? 'Analysing...' : '→ Extract learned preferences'}
              </button>
            </div>

            {prefsMsg && (
              <div style={{ ...s.card, borderColor: prefsMsg.startsWith('Only') ? '#3a2a1a' : '#2a3a2a' }}>
                <div style={{ ...s.section, color: prefsMsg.startsWith('Only') ? '#C4956A' : '#8DB4A0' }}>
                  {prefsMsg.startsWith('Only') ? 'Not enough data yet' : 'Extracted preferences — saved'}
                </div>
                <pre style={{ fontSize: '13px', color: '#888', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{prefsMsg}</pre>
              </div>
            )}

            {!prefsMsg && form.learned_preferences && (
              <div style={{ ...s.card, borderColor: '#2a2a2a' }}>
                <div style={s.section}>Current learned preferences</div>
                <pre style={{ fontSize: '13px', color: '#555', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{form.learned_preferences}</pre>
              </div>
            )}
          </>
        )}

      </div>
    </div>
  )
}