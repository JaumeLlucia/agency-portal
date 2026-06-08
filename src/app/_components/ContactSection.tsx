'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import Magnetic from './brand/Magnetic'

const EASE = [0.16, 1, 0.3, 1] as const
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '13px 16px', borderRadius: 12, border: '1px solid var(--skapa-border)',
  background: '#fff', fontFamily: 'var(--font-body)', fontSize: 15, color: 'var(--skapa-fg)', outline: 'none',
}

export default function ContactSection() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  // `website` is a honeypot field hidden from real users. Bots fill every field,
  // so a non-empty value flags the submission as spam (server discards it silently).
  const [form, setForm] = useState({ name: '', company: '', email: '', message: '', preference: 'email', website: '' })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('sending')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      })
      setState(res.ok ? 'sent' : 'error')
    } catch { setState('error') }
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value })

  return (
    <section id="contact" style={{ background: 'var(--skapa-linen)', padding: 'clamp(90px,15vh,170px) clamp(20px,5vw,56px)' }}>
      <div className="contact-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(40px,6vw,90px)', maxWidth: 1180, margin: '0 auto', alignItems: 'start' }}>
        <div>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>Let's talk</span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(34px,5vw,68px)', lineHeight: 0.98, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', margin: '16px 0 22px' }}>
            Tell us about<br />your brand.
          </h2>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: 16, lineHeight: 1.7, color: 'var(--skapa-bark)', maxWidth: 420 }}>
            A short note is enough. We&apos;ll come back within a day with a plan, a price, and a first taste of what your feed could look like.
          </p>
          <p style={{ marginTop: 28, fontFamily: 'var(--font-body)', fontSize: 13.5, color: 'var(--skapa-slate)' }}>
            No account, no commitment — just a conversation.
          </p>
        </div>

        {state === 'sent' ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}
            style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 18, padding: 'clamp(32px,4vw,48px)', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 40, color: 'var(--skapa-forest)' }}>✓</div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 28, letterSpacing: '-0.02em', color: 'var(--skapa-forest)', margin: '10px 0 8px' }}>Got it — thank you.</h3>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: 15, color: 'var(--skapa-bark)' }}>We'll be in touch within one business day.</p>
          </motion.div>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Honeypot — hidden from real users via aria + offscreen positioning. */}
            <input
              type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
              value={form.website} onChange={set('website')}
              style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
            />
            <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <input required placeholder="Your name" value={form.name} onChange={set('name')} style={inputStyle} />
              <input placeholder="Company (optional)" value={form.company} onChange={set('company')} style={inputStyle} />
            </div>
            <input required type="email" placeholder="Email" value={form.email} onChange={set('email')} style={inputStyle} />
            <textarea required placeholder="What does your brand do, and what do you need?" value={form.message} onChange={set('message')} rows={4} style={{ ...inputStyle, resize: 'vertical' }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0' }}>
              {[['email', 'Email me'], ['call', 'Schedule a call'], ['plan', 'Jump to a plan']].map(([v, l]) => (
                <button type="button" key={v} onClick={() => setForm({ ...form, preference: v })}
                  style={{
                    padding: '8px 16px', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 13, cursor: 'pointer',
                    border: `1px solid ${form.preference === v ? 'var(--skapa-forest)' : 'var(--skapa-border)'}`,
                    background: form.preference === v ? 'var(--skapa-forest)' : '#fff',
                    color: form.preference === v ? 'var(--skapa-bg)' : 'var(--skapa-bark)',
                  }}>{l}</button>
              ))}
            </div>
            <Magnetic strength={0.2} style={{ display: 'block' }}>
              <button type="submit" disabled={state === 'sending'}
                style={{ width: '100%', padding: '16px', borderRadius: 100, border: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500, cursor: state === 'sending' ? 'wait' : 'pointer' }}>
                {state === 'sending' ? 'Sending…' : 'Send it →'}
              </button>
            </Magnetic>
            {state === 'error' && <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#9b3b2f' }}>Something went wrong. Try again, or email us directly.</p>}
          </form>
        )}
      </div>
    </section>
  )
}
