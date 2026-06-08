'use client'

import { useState } from 'react'

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '13px 16px', borderRadius: 12, border: '1px solid var(--skapa-border)',
  background: '#fff', fontFamily: 'var(--font-body)', fontSize: 15, color: 'var(--skapa-fg)', outline: 'none',
}

export default function DeleteRequestForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [form, setForm] = useState({ name: '', email: '', accountEmail: '', reason: '', website: '' })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('sending')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          company: form.accountEmail ? `Account email: ${form.accountEmail}` : '',
          message: `[GDPR Art. 17 deletion request]\n\nAccount email on file: ${form.accountEmail || form.email}\n\nReason (optional): ${form.reason || '—'}`,
          preference: 'email',
          website: form.website,
        }),
      })
      setState(res.ok ? 'sent' : 'error')
    } catch { setState('error') }
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value })

  if (state === 'sent') {
    return (
      <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 18, padding: 'clamp(24px,4vw,40px)', textAlign: 'center' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 40, color: 'var(--skapa-forest)' }}>✓</div>
        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 22, letterSpacing: '-0.02em', color: 'var(--skapa-forest)', margin: '10px 0 8px' }}>Request received.</h3>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)' }}>
          We&apos;ll confirm within one business day and complete the deletion within 30 days. Check your email — including spam.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Honeypot. */}
      <input
        type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
        value={form.website} onChange={set('website')}
        style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />
      <input required placeholder="Your name" value={form.name} onChange={set('name')} style={inputStyle} />
      <input required type="email" placeholder="Email we should reply to" value={form.email} onChange={set('email')} style={inputStyle} />
      <input placeholder="Account email (if different)" value={form.accountEmail} onChange={set('accountEmail')} style={inputStyle} />
      <textarea placeholder="Reason (optional — not required to process the request)" value={form.reason} onChange={set('reason')} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
      <button type="submit" disabled={state === 'sending'}
        style={{ padding: '14px', borderRadius: 100, border: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500, cursor: state === 'sending' ? 'wait' : 'pointer' }}>
        {state === 'sending' ? 'Submitting…' : 'Submit deletion request'}
      </button>
      {state === 'error' && <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#9b3b2f' }}>Something went wrong. Please email us directly.</p>}
    </form>
  )
}
