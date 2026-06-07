'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import SmoothScroll from './brand/SmoothScroll'
import Wordmark from './brand/Wordmark'
import Magnetic from './brand/Magnetic'
import LuxeHero from './LuxeHero'
import PhonePipeline from './PhonePipeline'
import BrandPricing from './BrandPricing'
import ContactSection from './ContactSection'
import LandingCookieBanner from './LandingCookieBanner'

const EASE = [0.16, 1, 0.3, 1] as const
const NAV = [
  ['How it works', '#how'],
  ['Pricing', '#pricing'],
  ['Contact', '#contact'],
]

// ── Nav (fixed, morphs on scroll, dashboard-aware, mobile menu) ──────────────
function Nav({ dashboardUrl }: { dashboardUrl: string | null }) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  const cta = dashboardUrl ? ['Open dashboard', dashboardUrl] : ['Start now', '#pricing']

  return (
    <>
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100, height: 68,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 clamp(20px,5vw,56px)',
        background: scrolled ? 'rgba(245,242,235,0.82)' : 'transparent',
        backdropFilter: scrolled ? 'blur(18px)' : 'none', WebkitBackdropFilter: scrolled ? 'blur(18px)' : 'none',
        borderBottom: `1px solid ${scrolled ? 'var(--skapa-border)' : 'transparent'}`,
        transition: 'background 0.35s, border-color 0.35s, backdrop-filter 0.35s',
      }}>
        <a href="#top" style={{ textDecoration: 'none' }}><Wordmark size={26} /></a>
        <nav className="hide-sm" style={{ display: 'flex', alignItems: 'center', gap: 'clamp(20px,2.8vw,36px)', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)' }}>
          {NAV.map(([l, h]) => <a key={h} href={h} style={{ textDecoration: 'none', color: 'inherit' }}>{l}</a>)}
          {!dashboardUrl && (
            <a href="/portal" style={{ textDecoration: 'none', color: 'var(--skapa-bark)', fontSize: 13.5 }}>Log in</a>
          )}
          <Magnetic strength={0.5}>
            <a href={cta[1]} style={{ textDecoration: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '10px 20px', borderRadius: 100, fontSize: 13.5, fontWeight: 500, display: 'inline-block', boxShadow: '0 6px 18px rgba(45,69,48,0.18)' }}>{cta[0]}</a>
          </Magnetic>
        </nav>
        <button className="show-sm" onClick={() => setOpen(true)} aria-label="Menu"
          style={{ display: 'none', background: 'none', border: 'none', cursor: 'pointer', flexDirection: 'column', gap: 5, padding: 6 }}>
          <span style={{ width: 24, height: 2, background: 'var(--skapa-forest)', borderRadius: 2 }} />
          <span style={{ width: 24, height: 2, background: 'var(--skapa-forest)', borderRadius: 2 }} />
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
            style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--skapa-bg)', display: 'flex', flexDirection: 'column', padding: '24px clamp(20px,5vw,56px)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Wordmark size={26} />
              <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 28, color: 'var(--skapa-forest)', cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto', marginBottom: 'auto' }}>
              {NAV.map(([l, h], i) => (
                <motion.a key={h} href={h} onClick={() => setOpen(false)}
                  initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i, ease: EASE }}
                  style={{ textDecoration: 'none', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(38px,9vw,60px)', color: 'var(--skapa-forest)', padding: '6px 0', letterSpacing: '-0.03em' }}>{l}</motion.a>
              ))}
            </nav>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <a href={cta[1]} onClick={() => setOpen(false)} style={{ textDecoration: 'none', textAlign: 'center', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '16px', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500 }}>{cta[0]}</a>
              {!dashboardUrl && (
                <a href="/portal" onClick={() => setOpen(false)} style={{ textDecoration: 'none', textAlign: 'center', border: '1px solid var(--skapa-border)', color: 'var(--skapa-bark)', padding: '14px', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 14 }}>Log in</a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ── Pillars — clean, finished stacked rows (no empty grid cell) ──────────────
function Pillars() {
  const items = [
    ['01', 'Professional', 'Looks and feels like a traditional agency. The technology stays in the background — your brand stays front and centre.'],
    ['02', 'Efficient', 'Smart pipelines handle the whole content lifecycle, so the work that used to take a team takes a fraction of the time.'],
    ['03', 'Accessible', 'Professional content management without the agency price tag — made affordable through process, never by cutting quality.'],
    ['04', 'Nordic', 'Minimal and purposeful. Clean design, direct communication, no noise.'],
    ['05', 'Consistent', 'The same brand voice, every post, every platform, every month — and it sharpens as it learns what you approve.'],
  ]
  return (
    <section id="why" style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', padding: 'clamp(90px,15vh,170px) clamp(20px,5vw,56px)' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>What guides every post</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(34px,5.5vw,76px)', lineHeight: 0.98, letterSpacing: '-0.035em', margin: '16px 0 56px', maxWidth: '16ch' }}>
          Agency quality, without the agency.
        </h2>
        <div>
          {items.map(([n, t, d], i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, ease: EASE, delay: i * 0.05 }}
              style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 'clamp(20px,4vw,56px)', alignItems: 'baseline', padding: 'clamp(22px,3vw,32px) 0', borderTop: '1px solid rgba(245,242,235,0.16)' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(20px,2.2vw,28px)', color: 'var(--skapa-sage)' }}>{n}</span>
              <div className="pillar-row" style={{ display: 'grid', gridTemplateColumns: '0.7fr 1.3fr', gap: 'clamp(16px,3vw,48px)', alignItems: 'baseline' }}>
                <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(22px,2.6vw,34px)', letterSpacing: '-0.02em', margin: 0 }}>{t}</h3>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.4vw,16px)', lineHeight: 1.6, color: 'rgba(245,242,235,0.72)', margin: 0 }}>{d}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Footer (slim) ────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer style={{ background: 'var(--skapa-bg)', padding: 'clamp(56px,8vh,90px) clamp(20px,5vw,56px) 40px' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 28, paddingBottom: 36, borderBottom: '1px solid var(--skapa-border)' }}>
        <div>
          <Wordmark size={30} />
          <p style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 22, color: 'var(--skapa-bark)', marginTop: 14, letterSpacing: '-0.02em' }}>Built to create.</p>
        </div>
        <nav style={{ display: 'flex', gap: 'clamp(18px,3vw,32px)', flexWrap: 'wrap', fontFamily: 'var(--font-body)', fontSize: 14 }}>
          {NAV.map(([l, h]) => <a key={h} href={h} style={{ textDecoration: 'none', color: 'var(--skapa-bark)' }}>{l}</a>)}
          <a href="/privacy" style={{ textDecoration: 'none', color: 'var(--skapa-bark)' }}>Privacy</a>
          <a href="/terms" style={{ textDecoration: 'none', color: 'var(--skapa-bark)' }}>Terms</a>
        </nav>
      </div>
      <div style={{ maxWidth: 1180, margin: '0 auto', paddingTop: 22, fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)' }}>
        © {new Date().getFullYear()} Skapa — AI-powered content studio.
      </div>
    </footer>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function LandingPage({ dashboardUrl = null }: { dashboardUrl?: string | null }) {
  return (
    <SmoothScroll>
      <div id="top" />
      <Nav dashboardUrl={dashboardUrl} />
      <main>
        <LuxeHero />
        <PhonePipeline />
        <Pillars />
        <BrandPricing />
        <ContactSection />
        <Footer />
      </main>
      <LandingCookieBanner />
    </SmoothScroll>
  )
}
