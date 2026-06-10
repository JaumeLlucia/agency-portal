'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Magnetic from './brand/Magnetic'

const EASE = [0.16, 1, 0.3, 1] as const

const PLANS = [
  { tier: 'starter', name: 'Starter', price: 299, perPost: 37, line: 'Find your feet.',
    feats: ['8 polished posts + up to 10 stories every month', '1 platform of your choice', 'Captions written in your brand voice', 'A planned monthly content calendar', 'You approve — we publish, on schedule'] },
  { tier: 'growth', name: 'Growth', price: 599, perPost: 30, line: 'Hit your stride.', featured: true,
    feats: ['20 posts + up to 15 stories every month', 'Any 2 platforms', 'Scroll-stopping video reels', 'Carousels built to get saved & shared', 'A brand that learns from every approval', 'Priority in the content queue'] },
  { tier: 'pro', name: 'Pro', price: 999, perPost: 25, line: 'Go all in.',
    feats: ['40 posts + up to 20 stories every month', "Every platform you're on", 'Full reels + video coverage', 'Everything in Growth, at scale', 'Hands-on account support'] },
]

type FormState = { name: string; email: string; company: string }
type ModalState = { tier: string; planName: string; price: number } | null

export default function BrandPricing() {
  const [loading, setLoading]     = useState<string | null>(null)
  const [modal, setModal]         = useState<ModalState>(null)
  const [form, setForm]           = useState<FormState>({ name: '', email: '', company: '' })
  const [errors, setErrors]       = useState<Partial<FormState>>({})
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  // the featured-card lift lives in the animation now, so it must be gated in
  // JS — the CSS 'transform: none !important' mobile override can't reach
  // framer-motion's inline transform
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 861px)')
    const apply = () => setDesktop(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  function openModal(tier: string, planName: string, price: number) {
    setForm({ name: '', email: '', company: '' })
    setErrors({})
    setCheckoutError(null)
    setModal({ tier, planName, price })
  }

  function validate(): boolean {
    const e: Partial<FormState> = {}
    if (!form.name.trim())    e.name    = 'Your name is required.'
    if (!form.email.trim())   e.email   = 'Email is required.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Enter a valid email.'
    if (!form.company.trim()) e.company = 'Brand or company name is required.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!modal || !validate()) return

    setCheckoutError(null)
    setLoading(modal.tier)
    try {
      const res = await fetch('/api/stripe/checkout-public', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier:    modal.tier,
          name:    form.name.trim(),
          email:   form.email.trim(),
          company: form.company.trim(),
        }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        setCheckoutError(data.error || 'Something went wrong. Please try again.')
        setLoading(null)
      }
    } catch {
      setCheckoutError('Something went wrong. Please try again.')
      setLoading(null)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    padding: '11px 14px', borderRadius: 10,
    border: '1px solid var(--skapa-border)',
    background: 'var(--skapa-bg)', color: 'var(--skapa-fg)',
    fontSize: 15, fontFamily: 'var(--font-body)',
    outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 13, fontWeight: 500,
    color: 'var(--skapa-bark)', marginBottom: 7,
  }
  const errStyle: React.CSSProperties = {
    fontSize: 12, color: '#9b3b2f', marginTop: 5,
  }

  return (
    <>
      <section id="pricing" style={{ background: 'var(--skapa-bg)', padding: 'clamp(90px,15vh,170px) clamp(20px,5vw,56px)' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 'clamp(40px,6vh,72px)' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>04 — Plans</span>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(34px,5.5vw,76px)', lineHeight: 0.98, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', margin: '14px 0 14px' }}>
              One retainer. <span style={{ color: 'var(--skapa-bark)' }}>No agency.</span>
            </h2>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--skapa-fg)', maxWidth: 520, margin: '0 auto' }}>
              A fraction of an agency&apos;s cost. None of the meetings. Cancel anytime.
            </p>
          </div>

          <div className="price-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, alignItems: 'stretch' }}>
            {PLANS.map((p, i) => {
              const dark = !!p.featured
              return (
                <motion.div key={p.tier}
                  initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: dark && desktop ? -10 : 0 }} viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.7, ease: EASE, delay: i * 0.08 }}
                  style={{
                    position: 'relative', display: 'flex', flexDirection: 'column',
                    background: dark ? 'var(--skapa-forest)' : '#fff',
                    border: `1px solid ${dark ? 'var(--skapa-forest)' : 'var(--skapa-border)'}`,
                    borderRadius: 20, padding: 'clamp(28px,3vw,40px) clamp(24px,2.4vw,34px)',
                    boxShadow: dark ? '0 30px 70px -30px rgba(45,69,48,0.5)' : '0 1px 0 rgba(60,60,60,0.03)',
                  }}>
                  {dark && (
                    <span style={{ position: 'absolute', top: 18, right: 18, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--skapa-forest)', background: 'var(--skapa-sage)', borderRadius: 100, padding: '4px 11px', fontWeight: 600 }}>Most popular</span>
                  )}
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: dark ? 'var(--skapa-sage)' : 'var(--skapa-slate)', fontWeight: 500 }}>{p.name}</div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, fontSize: 28, letterSpacing: '-0.01em', color: dark ? 'var(--skapa-bg)' : 'var(--skapa-forest)', marginTop: 8 }}>{p.line}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 18 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 56, lineHeight: 1, color: dark ? 'var(--skapa-bg)' : 'var(--skapa-forest)' }}>€{p.price}</span>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: dark ? 'rgba(245,242,235,0.7)' : 'var(--skapa-slate)' }}>/mo</span>
                  </div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: dark ? 'rgba(245,242,235,0.5)' : 'var(--skapa-slate)', marginTop: 6 }}>≈ €{p.perPost} per post</div>

                  <div style={{ height: 1, background: dark ? 'rgba(245,242,235,0.16)' : 'var(--skapa-border)', margin: '26px 0' }} />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 13, marginBottom: 30 }}>
                    {p.feats.map(f => (
                      <div key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontFamily: 'var(--font-body)', fontSize: 14, color: dark ? 'rgba(245,242,235,0.86)' : 'var(--skapa-fg)' }}>
                        <span style={{ color: dark ? 'var(--skapa-sage)' : 'var(--skapa-forest)', fontSize: 13, lineHeight: 1.5 }}>✓</span>{f}
                      </div>
                    ))}
                  </div>

                  <Magnetic strength={0.25} style={{ marginTop: 'auto', display: 'block' }}>
                    <button onClick={() => openModal(p.tier, p.name, p.price)} disabled={loading !== null}
                      style={{
                        width: '100%', padding: '15px 24px', borderRadius: 100, border: 'none', cursor: loading ? 'wait' : 'pointer',
                        fontFamily: 'var(--font-body)', fontSize: 14.5, fontWeight: 500,
                        background: dark ? 'var(--skapa-bg)' : 'var(--skapa-forest)',
                        color: dark ? 'var(--skapa-forest)' : 'var(--skapa-bg)',
                        opacity: loading && loading !== p.tier ? 0.55 : 1, transition: 'opacity 0.15s',
                      }}>
                      {loading === p.tier ? 'Opening checkout…' : `Start ${p.name} →`}
                    </button>
                  </Magnetic>
                </motion.div>
              )
            })}
          </div>
          <p style={{ textAlign: 'center', marginTop: 36, fontFamily: 'var(--font-body)', fontSize: 13.5, color: 'var(--skapa-slate)' }}>
            Pick from Instagram, TikTok, LinkedIn and Facebook — whichever fit your brand.
          </p>
          <p style={{ textAlign: 'center', marginTop: 6, fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-slate)' }}>
            All prices in EUR, excluding applicable taxes.
          </p>
          <p style={{ textAlign: 'center', marginTop: 8, fontFamily: 'var(--font-body)', fontSize: 13.5, color: 'var(--skapa-slate)' }}>
            Not sure which plan fits?{' '}
            <a href="#contact" style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: 3 }}>Tell us about your brand</a>
            {' '}— we&apos;ll point you.
          </p>
        </div>
      </section>

      {/* ── Pre-checkout info modal ─────────────────────────────────────────── */}
      <AnimatePresence>
        {modal && (
          <motion.div
            key="modal-overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={e => { if (e.target === e.currentTarget) { setModal(null); setLoading(null) } }}
            style={{
              position: 'fixed', inset: 0, zIndex: 400,
              background: 'rgba(28,28,26,0.45)',
              backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '24px',
            }}
          >
            <motion.div
              key="modal-card"
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.3, ease: EASE }}
              style={{
                background: '#fff', borderRadius: 22,
                border: '1px solid var(--skapa-border)',
                boxShadow: '0 28px 64px rgba(28,28,26,0.18)',
                padding: 'clamp(28px,5vw,44px)',
                width: '100%', maxWidth: 460,
                position: 'relative',
              }}
            >
              {/* Close */}
              <button
                onClick={() => { setModal(null); setLoading(null) }}
                style={{ position: 'absolute', top: 18, right: 20, background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--skapa-slate)', lineHeight: 1 }}
                aria-label="Close"
              >×</button>

              {/* Header */}
              <div style={{ marginBottom: 28 }}>
                <div style={{ fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500, marginBottom: 6 }}>
                  {modal.planName} — €{modal.price}/mo
                </div>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(22px,4vw,28px)', fontWeight: 600, letterSpacing: '-0.025em', color: 'var(--skapa-forest)', margin: 0 }}>
                  Tell us about your brand
                </h2>
                <p style={{ fontSize: 14, color: 'var(--skapa-slate)', margin: '8px 0 0', lineHeight: 1.55 }}>
                  We&apos;ll create your Skapa account with this information. Takes 30 seconds.
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} noValidate>
                <div style={{ marginBottom: 18 }}>
                  <label style={labelStyle}>Your name <span style={{ color: '#9b3b2f' }}>*</span></label>
                  <input
                    type="text" placeholder="e.g. Maria García" autoComplete="name" value={form.name}
                    onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                    style={{ ...inputStyle, borderColor: errors.name ? '#9b3b2f' : undefined }}
                  />
                  {errors.name && <p style={errStyle}>{errors.name}</p>}
                </div>

                <div style={{ marginBottom: 18 }}>
                  <label style={labelStyle}>Email address <span style={{ color: '#9b3b2f' }}>*</span></label>
                  <input
                    type="email" placeholder="you@yourbrand.com" autoComplete="email" value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                    style={{ ...inputStyle, borderColor: errors.email ? '#9b3b2f' : undefined }}
                  />
                  {errors.email
                    ? <p style={errStyle}>{errors.email}</p>
                    : <p style={{ fontSize: 12, color: 'var(--skapa-slate)', marginTop: 5 }}>You&apos;ll use this to access your portal.</p>
                  }
                </div>

                <div style={{ marginBottom: 28 }}>
                  <label style={labelStyle}>Brand / company name <span style={{ color: '#9b3b2f' }}>*</span></label>
                  <input
                    type="text" placeholder="e.g. Goiko Grill" autoComplete="organization" value={form.company}
                    onChange={e => setForm(p => ({ ...p, company: e.target.value }))}
                    style={{ ...inputStyle, borderColor: errors.company ? '#9b3b2f' : undefined }}
                  />
                  {errors.company && <p style={errStyle}>{errors.company}</p>}
                </div>

                {checkoutError && (
                  <div role="alert" style={{
                    fontSize: 12, color: '#9b3b2f', background: 'rgba(155,59,47,0.08)',
                    border: '1px solid rgba(155,59,47,0.25)', borderRadius: 10,
                    padding: 10, marginBottom: 14, lineHeight: 1.5,
                  }}>
                    {checkoutError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading !== null}
                  style={{
                    width: '100%', padding: '15px 24px', borderRadius: 100, border: 'none',
                    background: 'var(--skapa-forest)', color: 'var(--skapa-bg)',
                    fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500,
                    cursor: loading ? 'wait' : 'pointer',
                    opacity: loading ? 0.7 : 1, transition: 'opacity 0.15s',
                  }}
                >
                  {loading ? 'Opening checkout…' : 'Continue to payment →'}
                </button>

                <p style={{ fontSize: 12, color: 'var(--skapa-slate)', textAlign: 'center', marginTop: 14 }}>
                  Secure checkout via Stripe. Cancel anytime.
                </p>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
