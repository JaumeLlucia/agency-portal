'use client'

/*
 * LandingPageV2 — the elevated landing spine.
 * Narrative: arrive (curtain → aurora hero) → capabilities (ticker) →
 * differentiation (Features) → demonstration (PhonePipeline) → proof
 * (ShowcaseV3 demo brands → ManifestoProof) → action (Pricing → Contact) →
 * closing scene (FooterV3). Global texture: film grain + custom cursor.
 */

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import SmoothScroll from './brand/SmoothScroll'
import Wordmark from './brand/Wordmark'
import Magnetic from './brand/Magnetic'
import PhonePipeline from './PhonePipeline'
import BrandPricing from './BrandPricing'
import ContactSection from './ContactSection'
import LandingCookieBanner from './LandingCookieBanner'
import IntroCurtain from './landing/IntroCurtain'
import HeroV3 from './landing/HeroV3'
import TickerV3 from './landing/TickerV3'
import ShowcaseV3 from './landing/ShowcaseV3'
import ManifestoProof from './landing/ManifestoProof'
import FooterV3 from './landing/FooterV3'
import GrainOverlay from './landing/GrainOverlay'
import CustomCursor from './landing/CustomCursor'

const EASE = [0.16, 1, 0.3, 1] as const

// ── Nav ───────────────────────────────────────────────────────────────────────
function NavV2({ dashboardUrl }: { dashboardUrl: string | null }) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 60)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  const cta = dashboardUrl ? ['Dashboard', dashboardUrl] : ['Get started', '/#pricing']
  const navLinks = [['How it works', '#how'], ['Pricing', '#pricing'], ['Contact', '#contact']] as const

  return (
    <>
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        height: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 clamp(20px,5vw,56px)',
        background: scrolled ? 'rgba(245,242,235,0.9)' : 'transparent',
        backdropFilter: scrolled ? 'blur(20px)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(20px)' : 'none',
        borderBottom: `1px solid ${scrolled ? 'var(--skapa-border)' : 'transparent'}`,
        transition: 'background 0.4s, border-color 0.4s',
      }}>
        <a href="#top" style={{ textDecoration: 'none' }}>
          <Wordmark size={28} style={!scrolled ? { filter: 'brightness(0) invert(1) sepia(0.3) saturate(0.5) brightness(1.3)' } : undefined} />
        </a>
        <nav className="hide-sm" style={{ display: 'flex', alignItems: 'center', gap: 'clamp(18px,2.5vw,32px)', fontFamily: 'var(--font-body)', fontSize: 14 }}>
          {navLinks.map(([l, h]) => (
            <a key={h} href={h} className="lp3-link" style={{ textDecoration: 'none', color: scrolled ? 'var(--skapa-bark)' : 'rgba(245,242,235,0.72)', transition: 'color 0.3s' }}>{l}</a>
          ))}
          <Magnetic strength={0.4}>
            <a href={cta[1]} style={{
              textDecoration: 'none',
              background: scrolled ? 'var(--skapa-forest)' : 'rgba(245,242,235,0.1)',
              border: `1px solid ${scrolled ? 'transparent' : 'rgba(245,242,235,0.22)'}`,
              color: scrolled ? 'var(--skapa-bg)' : 'rgba(245,242,235,0.88)',
              padding: '10px 22px', borderRadius: 100, fontSize: 13.5, fontWeight: 500,
              display: 'inline-block', transition: 'background 0.3s, border-color 0.3s',
            }}>{cta[0]}</a>
          </Magnetic>
        </nav>
        <button className="show-sm" onClick={() => setOpen(true)} aria-label="Menu"
          style={{ display: 'none', background: 'none', border: 'none', cursor: 'pointer', padding: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {[0, 1].map(i => <span key={i} style={{ width: 22, height: 2, background: scrolled ? 'var(--skapa-forest)' : 'var(--skapa-bg)', borderRadius: 2, display: 'block' }} />)}
          </div>
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--skapa-dark)', display: 'flex', flexDirection: 'column', padding: '24px clamp(20px,5vw,56px)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Wordmark size={28} style={{ filter: 'brightness(0) invert(1) sepia(0.3) saturate(0.5) brightness(1.3)' }} />
              <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: 'none', border: 'none', color: 'var(--skapa-bg)', fontSize: 30, cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 0, marginTop: 'auto', marginBottom: 'auto' }}>
              {navLinks.map(([l, h], i) => (
                <motion.a key={h} href={h} onClick={() => setOpen(false)}
                  initial={{ opacity: 0, x: -22 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i, ease: EASE }}
                  style={{ textDecoration: 'none', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(34px,8vw,52px)', color: 'var(--skapa-bg)', letterSpacing: '-0.03em', padding: '12px 0', borderBottom: '1px solid rgba(245,242,235,0.1)', display: 'block' }}>
                  {l}
                </motion.a>
              ))}
            </nav>
            <div style={{ marginTop: 32 }}>
              <a href={cta[1]} onClick={() => setOpen(false)} style={{ textDecoration: 'none', textAlign: 'center', display: 'block', background: 'var(--skapa-bg)', color: 'var(--skapa-forest)', padding: '17px', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600 }}>{cta[0]}</a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ── Features ──────────────────────────────────────────────────────────────────
function Features() {
  const cards = [
    { n: '01', h: 'No briefs. Ever.', p: 'Tell us about your brand once. We build a brand brain from it — voice, audience, pillars, look. From there, every post comes pre-briefed.', dark: false },
    { n: '02', h: 'It learns as you approve.', p: 'Every approval writes a rule. Your preferences accumulate into a living style guide — sharpening every generation that follows.', dark: true },
    { n: '03', h: 'Posted. Automatically.', p: 'One tap to approve. Skapa schedules and publishes across every platform — right time, right caption, right format. Every month.', dark: false },
  ]
  return (
    <section style={{ background: 'var(--skapa-bg)', padding: 'clamp(80px,12vh,140px) clamp(20px,5vw,60px)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <div style={{ marginBottom: 'clamp(48px,6vh,76px)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>
            <span style={{ width: 24, height: 1, background: 'var(--skapa-slate)', display: 'inline-block' }} />01 — How it&apos;s different
          </span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(38px,5.8vw,76px)', lineHeight: 0.95, letterSpacing: '-0.042em', color: 'var(--skapa-forest)', margin: '14px 0 0', maxWidth: '16ch' }}>
            A system, not a service.
          </h2>
        </div>
        <div className="feature-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'clamp(14px,2vw,24px)' }}>
          {cards.map((c, i) => (
            <motion.div key={c.n}
              initial={{ opacity: 0, y: 36 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.7, ease: EASE, delay: i * 0.1 }}
              whileHover={{ y: -7, transition: { duration: 0.3, ease: EASE } }}
              style={{ background: c.dark ? 'var(--skapa-dark)' : '#fff', border: `1px solid ${c.dark ? 'var(--skapa-dark)' : 'var(--skapa-border)'}`, borderRadius: 22, padding: 'clamp(28px,3vw,44px)', display: 'flex', flexDirection: 'column', cursor: 'default' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(56px,6vw,80px)', lineHeight: 1, letterSpacing: '-0.06em', color: c.dark ? 'rgba(157,174,159,0.12)' : 'var(--skapa-linen)', display: 'block', marginBottom: 28 }}>{c.n}</span>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(22px,2.4vw,32px)', lineHeight: 1.08, letterSpacing: '-0.028em', color: c.dark ? 'var(--skapa-bg)' : 'var(--skapa-forest)', margin: '0 0 14px' }}>{c.h}</h3>
              <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.3vw,16px)', lineHeight: 1.68, color: c.dark ? 'rgba(245,242,235,0.56)' : 'var(--skapa-fg)', margin: 0, flex: 1 }}>{c.p}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Pricing transition band ───────────────────────────────────────────────────
function PricingBand() {
  return (
    <div style={{ background: 'var(--skapa-bg)', padding: 'clamp(36px,5vh,56px) clamp(20px,5vw,60px) 0', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3em', lineHeight: 1 }}>
        {/* forest outline — the old linen stroke was ~1.2:1 against the bg, invisible */}
        <span aria-hidden style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(80px,16vw,220px)', letterSpacing: '-0.06em', color: 'transparent', WebkitTextStroke: '1.5px rgba(45,69,48,0.3)', userSelect: 'none', display: 'block' }}>Plans</span>
        <span style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, fontSize: 'clamp(14px,1.4vw,18px)', color: 'var(--skapa-bark)', letterSpacing: '0.01em', paddingBottom: '0.2em' }}>cancel anytime</span>
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function LandingPageV2({ dashboardUrl = null }: { dashboardUrl?: string | null }) {
  return (
    <SmoothScroll>
      <div id="lp3-root">
        <div id="top" />
        <IntroCurtain />
        <NavV2 dashboardUrl={dashboardUrl} />
        <main>
          <HeroV3 />
          <TickerV3 />
          <Features />
          <PhonePipeline />
          <ShowcaseV3 />
          <ManifestoProof />
          <PricingBand />
          <BrandPricing />
          <ContactSection />
          <FooterV3 />
        </main>
        <GrainOverlay />
        <CustomCursor />
        <LandingCookieBanner />
      </div>
    </SmoothScroll>
  )
}
