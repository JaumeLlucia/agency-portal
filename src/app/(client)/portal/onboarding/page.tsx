'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const S = {
  bg:      '#F5F2EB',
  fg:      '#3C3C3C',
  muted:   '#5E4B3B',
  subtle:  '#6B7B84',
  accent:  '#2D4530',
  border:  '#CEC8B5',
  borderHover: '#B0ACA6',
  card:    '#FFFFFF',
  input:   '#FFFFFF',
}
const FONT_DISPLAY = "var(--font-display), Georgia, serif"
const FONT_BODY = "var(--font-body), system-ui, sans-serif"

const VOICE_OPTIONS = ['Warm', 'Professional', 'Bold', 'Playful', 'Friendly', 'Authoritative', 'Inspiring', 'Educational', 'Casual', 'Elegant']
const VISUAL_STYLES = ['Clean & minimal', 'Bold & vibrant', 'Natural & warm', 'Dark & moody', 'Corporate & polished', 'Artistic & creative']
const PILLAR_SUGGESTIONS = ['Behind the scenes', 'Product showcase', 'Team stories', 'Customer testimonials', 'Educational tips', 'Industry news', 'Promotions & offers', 'Events & milestones']

interface FormState {
  company_name:    string
  website:         string
  tagline:         string
  mission:         string
  target_audience: string
  brand_voice:     string[]
  content_pillars: string[]
  visual_style:    string
  primary_color:   string
  secondary_color: string
  competitors:     string
}

const EMPTY: FormState = {
  company_name: '', website: '', tagline: '', mission: '',
  target_audience: '', brand_voice: [], content_pillars: [],
  visual_style: '', primary_color: '#2D4530', secondary_color: '#5E4B3B',
  competitors: '',
}

export default function OnboardingPage() {
  const router = useRouter()
  const [step, setStep]       = useState(1)
  const [form, setForm]       = useState<FormState>(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone]       = useState(false)
  const [skipped, setSkipped] = useState(false)

  const totalSteps = 4

  function set(field: keyof FormState, value: FormState[keyof FormState]) {
    setForm(f => ({ ...f, [field]: value }))
  }

  function toggleVoice(v: string) {
    set('brand_voice', form.brand_voice.includes(v)
      ? form.brand_voice.filter(x => x !== v)
      : [...form.brand_voice, v].slice(0, 5)
    )
  }

  function togglePillar(p: string) {
    set('content_pillars', form.content_pillars.includes(p)
      ? form.content_pillars.filter(x => x !== p)
      : [...form.content_pillars, p].slice(0, 8)
    )
  }

  async function submit() {
    setSubmitting(true)
    try {
      const res = await fetch('/api/portal/brand-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (res.ok) setDone(true)
    } finally {
      setSubmitting(false)
    }
  }

  async function skip() {
    // Mark tutorial and onboarding as known-pending, go to portal
    await fetch('/api/portal/tutorial-done', { method: 'POST' })
    setSkipped(true)
    setTimeout(() => router.push('/portal'), 1200)
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '12px 14px', fontSize: '14px',
    background: S.input, border: `1px solid ${S.border}`, borderRadius: '8px',
    color: S.fg, outline: 'none', boxSizing: 'border-box',
    fontFamily: FONT_BODY,
  }
  const labelStyle: React.CSSProperties = {
    fontSize: '13px', fontWeight: '500', color: S.fg,
    display: 'block', marginBottom: '8px',
  }
  const hintStyle: React.CSSProperties = {
    fontSize: '12px', color: S.subtle, marginBottom: '12px', lineHeight: '1.5',
  }

  if (done) {
    return (
      <div style={{ minHeight: '100vh', background: S.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', fontFamily: FONT_BODY }}>
        <div style={{ textAlign: 'center', maxWidth: '480px' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', border: `2px solid ${S.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 28px', color: S.accent, fontSize: '24px' }}>
            ✓
          </div>
          <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: '32px', fontWeight: '400', color: S.fg, marginBottom: '16px', letterSpacing: '-0.5px' }}>
            Brand profile submitted
          </h1>
          <p style={{ fontSize: '15px', lineHeight: '1.7', color: S.muted, marginBottom: '36px' }}>
            Your content manager will review your profile and may reach out with a few questions
            before creating your first content plan.
          </p>
          <a href="/portal" style={{ display: 'inline-block', padding: '13px 28px', background: S.fg, color: S.bg, borderRadius: '9px', textDecoration: 'none', fontSize: '14px' }}>
            Go to your portal →
          </a>
        </div>
      </div>
    )
  }

  if (skipped) {
    return (
      <div style={{ minHeight: '100vh', background: S.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', fontFamily: FONT_BODY }}>
        <div style={{ textAlign: 'center', maxWidth: '400px', color: S.muted, fontSize: '15px' }}>
          Got it — your content manager will be in touch soon.
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: S.bg, fontFamily: FONT_BODY, color: S.fg, padding: '40px 24px' }}>
      <div style={{ maxWidth: '620px', margin: '0 auto' }}>

        {/* Header */}
        <div style={{ marginBottom: '40px' }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: '18px', color: S.accent, marginBottom: '32px' }}>Skapa</div>
          <h1 style={{ fontFamily: FONT_DISPLAY, fontSize: '28px', fontWeight: '400', marginBottom: '10px', letterSpacing: '-0.5px' }}>
            Tell us about your brand
          </h1>
          <p style={{ fontSize: '14px', color: S.muted, lineHeight: '1.6' }}>
            This helps us create content that actually sounds like you. Takes about 5 minutes.
            You can also skip and let your content manager set this up with you.
          </p>
        </div>

        {/* Progress */}
        <div style={{ display: 'flex', gap: '6px', marginBottom: '40px' }}>
          {Array.from({ length: totalSteps }, (_, i) => (
            <div key={i} style={{
              flex: 1, height: '3px', borderRadius: '3px',
              background: i < step ? S.accent : S.border,
              transition: 'background 0.2s',
            }} />
          ))}
        </div>

        {/* ── Step 1: Basics ───────────────────────────────────────────────── */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '4px' }}>
              Step 1 — The basics
            </div>

            <div>
              <label style={labelStyle}>Company or brand name</label>
              <input value={form.company_name} onChange={e => set('company_name', e.target.value)}
                placeholder="e.g. Goiko Grill" style={inputStyle} />
            </div>

            <div>
              <label style={labelStyle}>Website</label>
              <input value={form.website} onChange={e => set('website', e.target.value)}
                placeholder="https://yourbrand.com" type="url" style={inputStyle} />
              <div style={{ ...hintStyle, marginTop: '6px' }}>We&apos;ll use this to understand your visual style and copywriting tone.</div>
            </div>

            <div>
              <label style={labelStyle}>Tagline <span style={{ fontWeight: '400', color: S.subtle }}>(optional)</span></label>
              <input value={form.tagline} onChange={e => set('tagline', e.target.value)}
                placeholder="e.g. Crafted for the curious" style={inputStyle} />
            </div>

            <div>
              <label style={labelStyle}>What does your brand do?</label>
              <div style={hintStyle}>One or two sentences. Plain language — no marketing jargon.</div>
              <textarea value={form.mission} onChange={e => set('mission', e.target.value)}
                placeholder="e.g. We run three burger restaurants in Barcelona, focused on quality ingredients and a great atmosphere for friends and families."
                rows={4} style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }} />
            </div>
          </div>
        )}

        {/* ── Step 2: Audience & voice ─────────────────────────────────────── */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '4px' }}>
              Step 2 — Audience & voice
            </div>

            <div>
              <label style={labelStyle}>Who do you want to reach?</label>
              <div style={hintStyle}>Describe your ideal customer or follower — their age, interests, lifestyle, or role.</div>
              <textarea value={form.target_audience} onChange={e => set('target_audience', e.target.value)}
                placeholder="e.g. 25–40 year olds in urban areas who value quality dining experiences and eat out 2–3 times per week."
                rows={3} style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }} />
            </div>

            <div>
              <label style={labelStyle}>Brand voice <span style={{ fontWeight: '400', color: S.subtle }}>(pick up to 5)</span></label>
              <div style={hintStyle}>How should your content feel and sound?</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {VOICE_OPTIONS.map(v => {
                  const selected = form.brand_voice.includes(v)
                  return (
                    <button key={v} onClick={() => toggleVoice(v)} style={{
                      padding: '7px 14px', fontSize: '13px', borderRadius: '20px', cursor: 'pointer',
                      border: `1px solid ${selected ? S.accent : S.border}`,
                      background: selected ? `${S.accent}15` : S.card,
                      color: selected ? S.accent : S.muted,
                      transition: 'all 0.15s',
                    }}>
                      {v}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label style={labelStyle}>Any competitors to keep in mind? <span style={{ fontWeight: '400', color: S.subtle }}>(optional)</span></label>
              <input value={form.competitors} onChange={e => set('competitors', e.target.value)}
                placeholder="e.g. Brand X, Brand Y" style={inputStyle} />
            </div>
          </div>
        )}

        {/* ── Step 3: Content direction ─────────────────────────────────────── */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '4px' }}>
              Step 3 — Content direction
            </div>

            <div>
              <label style={labelStyle}>What do you want to post about? <span style={{ fontWeight: '400', color: S.subtle }}>(pick up to 8)</span></label>
              <div style={hintStyle}>These become the recurring themes across your monthly content plan.</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {PILLAR_SUGGESTIONS.map(p => {
                  const selected = form.content_pillars.includes(p)
                  return (
                    <button key={p} onClick={() => togglePillar(p)} style={{
                      padding: '7px 14px', fontSize: '13px', borderRadius: '20px', cursor: 'pointer',
                      border: `1px solid ${selected ? S.accent : S.border}`,
                      background: selected ? `${S.accent}15` : S.card,
                      color: selected ? S.accent : S.muted,
                      transition: 'all 0.15s',
                    }}>
                      {p}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label style={labelStyle}>Visual style</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {VISUAL_STYLES.map(vs => {
                  const selected = form.visual_style === vs
                  return (
                    <button key={vs} onClick={() => set('visual_style', vs)} style={{
                      padding: '12px 16px', fontSize: '13px', borderRadius: '8px', cursor: 'pointer',
                      textAlign: 'left',
                      border: `1px solid ${selected ? S.accent : S.border}`,
                      background: selected ? `${S.accent}15` : S.card,
                      color: selected ? S.accent : S.muted,
                      transition: 'all 0.15s',
                    }}>
                      {vs}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── Step 4: Colors ───────────────────────────────────────────────── */}
        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '4px' }}>
              Step 4 — Brand colors
            </div>
            <p style={{ fontSize: '14px', color: S.muted, margin: 0, lineHeight: '1.6' }}>
              These help us match your visual identity in generated images and carousels.
              Don&apos;t worry if you&apos;re not sure — your content manager can adjust them.
            </p>

            {[
              { field: 'primary_color' as const, label: 'Primary color', hint: 'Your main brand color — used most often.' },
              { field: 'secondary_color' as const, label: 'Secondary color', hint: 'A complementary accent color.' },
            ].map(({ field, label, hint }) => (
              <div key={field}>
                <label style={labelStyle}>{label}</label>
                <div style={hintStyle}>{hint}</div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <input type="color" value={form[field]} onChange={e => set(field, e.target.value)}
                    style={{ width: '48px', height: '48px', padding: '2px', border: `1px solid ${S.border}`, borderRadius: '8px', cursor: 'pointer', background: 'none' }} />
                  <input value={form[field]} onChange={e => set(field, e.target.value)}
                    placeholder="#000000" style={{ ...inputStyle, width: '140px', flex: 'none' }} />
                  <div style={{ width: '40px', height: '40px', borderRadius: '6px', background: form[field], border: `1px solid ${S.border}`, flexShrink: 0 }} />
                </div>
              </div>
            ))}

            {/* Summary */}
            <div style={{ background: S.card, border: `1px solid ${S.border}`, borderRadius: '12px', padding: '24px', marginTop: '8px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: S.subtle, marginBottom: '16px' }}>
                Your submission
              </div>
              {[
                { label: 'Brand', value: form.company_name || '—' },
                { label: 'Website', value: form.website || '—' },
                { label: 'Voice', value: form.brand_voice.join(', ') || '—' },
                { label: 'Topics', value: form.content_pillars.join(', ') || '—' },
                { label: 'Style', value: form.visual_style || '—' },
              ].map(row => (
                <div key={row.label} style={{ display: 'flex', gap: '16px', fontSize: '13px', marginBottom: '10px' }}>
                  <span style={{ color: S.subtle, minWidth: '70px' }}>{row.label}</span>
                  <span style={{ color: S.fg }}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '40px', paddingTop: '24px', borderTop: `1px solid ${S.border}` }}>
          <div>
            {step > 1 ? (
              <button onClick={() => setStep(s => s - 1)} style={{
                padding: '11px 22px', background: 'transparent', border: `1px solid ${S.border}`,
                borderRadius: '8px', color: S.muted, fontSize: '14px', cursor: 'pointer',
              }}>
                ← Back
              </button>
            ) : (
              <button onClick={skip} style={{
                padding: '11px 22px', background: 'transparent', border: 'none',
                color: S.subtle, fontSize: '13px', cursor: 'pointer',
                textDecoration: 'underline', textUnderlineOffset: '3px',
              }}>
                Skip — my manager will help me
              </button>
            )}
          </div>

          {step < totalSteps ? (
            <button onClick={() => setStep(s => s + 1)} style={{
              padding: '11px 28px', background: S.fg, color: S.bg,
              border: 'none', borderRadius: '8px', fontSize: '14px', cursor: 'pointer', fontWeight: '500',
            }}>
              Continue →
            </button>
          ) : (
            <button onClick={submit} disabled={submitting} style={{
              padding: '11px 28px', background: S.accent, color: '#FFFFFF',
              border: 'none', borderRadius: '8px', fontSize: '14px', cursor: submitting ? 'wait' : 'pointer', fontWeight: '500',
              opacity: submitting ? 0.7 : 1,
            }}>
              {submitting ? 'Submitting…' : 'Submit brand profile →'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
