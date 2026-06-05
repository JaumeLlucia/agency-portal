'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import Magnetic from './brand/Magnetic'

const EASE = [0.16, 1, 0.3, 1] as const

const PLANS = [
  { tier: 'starter', name: 'Starter', price: 299, line: 'Instagram presence.',
    feats: ['8 feed posts / month', 'Up to 10 stories / month', 'Instagram', 'Captions + hashtag strategy', 'Monthly content calendar'] },
  { tier: 'growth', name: 'Growth', price: 599, line: 'Multi-platform + video.', featured: true,
    feats: ['20 feed posts / month', 'Up to 15 stories / month', '2 platforms', 'Video reels', 'Captions + hashtag strategy', 'Monthly content calendar'] },
  { tier: 'pro', name: 'Pro', price: 999, line: 'Full social management.',
    feats: ['40 feed posts / month', 'Up to 20 stories / month', 'All platforms', 'Video reels', 'Captions + hashtag strategy', 'Monthly content calendar'] },
]

export default function BrandPricing() {
  const [loading, setLoading] = useState<string | null>(null)

  async function startCheckout(tier: string) {
    setLoading(tier)
    try {
      const res = await fetch('/api/stripe/checkout-public', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      })
      const data = await res.json()
      if (data.url) window.location.href = data.url
      else { alert('Something went wrong. Please try again.'); setLoading(null) }
    } catch { alert('Something went wrong. Please try again.'); setLoading(null) }
  }

  return (
    <section id="pricing" style={{ background: 'var(--skapa-bg)', padding: 'clamp(90px,15vh,170px) clamp(20px,5vw,56px)' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 'clamp(40px,6vh,72px)' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>Plans</span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(34px,5.5vw,76px)', lineHeight: 1.02, letterSpacing: '-0.02em', color: 'var(--skapa-forest)', margin: '14px 0 14px' }}>
            One retainer. <span style={{ fontStyle: 'italic', color: 'var(--skapa-bark)' }}>No agency.</span>
          </h2>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--skapa-fg)', maxWidth: 520, margin: '0 auto' }}>
            A fraction of an agency's cost. None of the meetings. Cancel anytime.
          </p>
        </div>

        <div className="price-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, alignItems: 'stretch' }}>
          {PLANS.map((p, i) => {
            const dark = !!p.featured
            return (
              <motion.div key={p.tier}
                initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.7, ease: EASE, delay: i * 0.08 }}
                style={{
                  position: 'relative', display: 'flex', flexDirection: 'column',
                  background: dark ? 'var(--skapa-forest)' : '#fff',
                  border: `1px solid ${dark ? 'var(--skapa-forest)' : 'var(--skapa-border)'}`,
                  borderRadius: 20, padding: 'clamp(28px,3vw,40px) clamp(24px,2.4vw,34px)',
                  transform: dark ? 'translateY(-10px)' : undefined,
                  boxShadow: dark ? '0 30px 70px -30px rgba(45,69,48,0.5)' : '0 1px 0 rgba(60,60,60,0.03)',
                }}>
                {dark && (
                  <span style={{ position: 'absolute', top: 18, right: 18, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--skapa-forest)', background: 'var(--skapa-sage)', borderRadius: 100, padding: '4px 11px', fontWeight: 600 }}>Most popular</span>
                )}
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: dark ? 'var(--skapa-sage)' : 'var(--skapa-slate)', fontWeight: 500 }}>{p.name}</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, color: dark ? 'var(--skapa-bg)' : 'var(--skapa-bark)', marginTop: 6, fontStyle: 'italic' }}>{p.line}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 18 }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 56, lineHeight: 1, color: dark ? 'var(--skapa-bg)' : 'var(--skapa-forest)' }}>€{p.price}</span>
                  <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: dark ? 'rgba(245,242,235,0.7)' : 'var(--skapa-slate)' }}>/mo</span>
                </div>

                <div style={{ height: 1, background: dark ? 'rgba(245,242,235,0.16)' : 'var(--skapa-border)', margin: '26px 0' }} />

                <div style={{ display: 'flex', flexDirection: 'column', gap: 13, marginBottom: 30 }}>
                  {p.feats.map(f => (
                    <div key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontFamily: 'var(--font-body)', fontSize: 14, color: dark ? 'rgba(245,242,235,0.86)' : 'var(--skapa-fg)' }}>
                      <span style={{ color: dark ? 'var(--skapa-sage)' : 'var(--skapa-forest)', fontSize: 13, lineHeight: 1.5 }}>✓</span>{f}
                    </div>
                  ))}
                </div>

                <Magnetic strength={0.25} style={{ marginTop: 'auto', display: 'block' }}>
                  <button onClick={() => startCheckout(p.tier)} disabled={loading !== null}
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
        <p style={{ textAlign: 'center', marginTop: 30, fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--skapa-slate)' }}>
          Not sure which fits? <a href="#contact" style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: 3 }}>Tell us about your brand</a> — we'll point you.
        </p>
      </div>
    </section>
  )
}
