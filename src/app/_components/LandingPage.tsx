'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence, useScroll, useTransform, type MotionValue } from 'framer-motion'
import SmoothScroll from './brand/SmoothScroll'
import Wordmark from './brand/Wordmark'
import Magnetic from './brand/Magnetic'
import LuxeHero from './LuxeHero'
import PhonePipeline from './PhonePipeline'
import ScrollRevealMedia from './ScrollRevealMedia'
import BrandPricing from './BrandPricing'
import ContactSection from './ContactSection'
import LandingCookieBanner from './LandingCookieBanner'

const EASE = [0.16, 1, 0.3, 1] as const
const NAV = [
  ['How it works', '#how'],
  ['Why Skapa', '#why'],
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
        <a href="#top" style={{ textDecoration: 'none' }}><Wordmark size={25} /></a>
        <nav className="hide-sm" style={{ display: 'flex', alignItems: 'center', gap: 'clamp(18px,2.6vw,34px)', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)' }}>
          {NAV.map(([l, h]) => <a key={h} href={h} style={{ textDecoration: 'none', color: 'inherit' }}>{l}</a>)}
          <Magnetic strength={0.5}>
            <a href={cta[1]} style={{ textDecoration: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '10px 20px', borderRadius: 100, fontSize: 13.5, fontWeight: 500, display: 'inline-block', boxShadow: '0 6px 18px rgba(45,69,48,0.18)' }}>{cta[0]}</a>
          </Magnetic>
        </nav>
        {/* mobile burger */}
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
              <Wordmark size={25} />
              <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 28, color: 'var(--skapa-forest)', cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto', marginBottom: 'auto' }}>
              {NAV.map(([l, h], i) => (
                <motion.a key={h} href={h} onClick={() => setOpen(false)}
                  initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i, ease: EASE }}
                  style={{ textDecoration: 'none', fontFamily: 'var(--font-display)', fontSize: 'clamp(38px,9vw,64px)', fontWeight: 300, color: 'var(--skapa-forest)', padding: '6px 0' }}>{l}</motion.a>
              ))}
            </nav>
            <a href={cta[1]} onClick={() => setOpen(false)} style={{ textDecoration: 'none', textAlign: 'center', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '16px', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500 }}>{cta[0]}</a>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ── Why / mission (scroll-lit, board mission verbatim) ───────────────────────
const MISSION = "Skapa manages professional social media content for growing businesses — end-to-end, through AI-optimised pipelines built to deliver consistent, high-quality results.".split(' ')
function Word({ progress, range, children }: { progress: MotionValue<number>; range: [number, number]; children: string }) {
  const color = useTransform(progress, range, ['var(--skapa-border)', 'var(--skapa-forest)'])
  return <motion.span style={{ color }}>{children}</motion.span>
}
function Why() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.45'] })
  return (
    <section id="why" style={{ background: 'var(--skapa-bg)', padding: 'clamp(80px,14vh,160px) clamp(20px,5vw,56px)' }}>
      <div ref={ref} style={{ maxWidth: 1000, margin: '0 auto' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>What we do</span>
        <p style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(26px,4vw,54px)', lineHeight: 1.25, letterSpacing: '-0.01em', marginTop: 22, display: 'flex', flexWrap: 'wrap', gap: '0 0.26em' }}>
          {MISSION.map((w, i) => <Word key={i} progress={scrollYProgress} range={[i / MISSION.length, (i + 1) / MISSION.length]}>{w}</Word>)}
        </p>
      </div>
    </section>
  )
}

// ── Brand pillars (board content) ────────────────────────────────────────────
function Pillars() {
  const items = [
    ['01', 'Professional', 'Looks and feels like a traditional agency. The technology stays in the background — your brand stays front and centre.'],
    ['02', 'Efficient', 'AI-optimised pipelines handle the full content lifecycle. The advantage is process — the output is always agency-grade.'],
    ['03', 'Accessible', 'Professional content management, made accessible through smarter processes — not by reducing quality.'],
    ['04', 'Nordic', 'Minimal and purposeful. Clean design, direct communication, no noise.'],
    ['05', 'Consistent', 'The same brand voice — every post, every platform, every month.'],
  ]
  return (
    <section style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', padding: 'clamp(90px,15vh,170px) clamp(20px,5vw,56px)' }}>
      <div style={{ maxWidth: 1240, margin: '0 auto' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>What guides every post</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(32px,5vw,72px)', lineHeight: 1.04, letterSpacing: '-0.02em', margin: '16px 0 48px', maxWidth: '16ch' }}>
          Agency quality, <span style={{ fontStyle: 'italic', color: 'var(--skapa-sage)' }}>without the agency.</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(258px, 1fr))', gap: 1, background: 'rgba(245,242,235,0.12)', border: '1px solid rgba(245,242,235,0.12)', borderRadius: 16, overflow: 'hidden' }}>
          {items.map(([n, t, d], i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.7, ease: EASE, delay: (i % 3) * 0.08 }}
              style={{ background: 'var(--skapa-dark)', padding: 'clamp(24px,3vw,38px)' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 32, color: 'var(--skapa-sage)', fontWeight: 300 }}>{n}</div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 26, margin: '6px 0 10px' }}>{t}</h3>
              <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.6, color: 'rgba(245,242,235,0.7)' }}>{d}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer style={{ background: 'var(--skapa-bg)', padding: 'clamp(48px,7vh,80px) clamp(20px,5vw,56px) 40px' }}>
      <div className="footer-grid" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr', gap: 40, maxWidth: 1180, margin: '0 auto', paddingBottom: 40, borderBottom: '1px solid var(--skapa-border)' }}>
        <div>
          <Wordmark size={26} />
          <p style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontSize: 20, color: 'var(--skapa-bark)', marginTop: 14 }}>Built to create.</p>
        </div>
        <div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 14 }}>Explore</div>
          {NAV.map(([l, h]) => <a key={h} href={h} style={{ display: 'block', textDecoration: 'none', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)', padding: '5px 0' }}>{l}</a>)}
        </div>
        <div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 14 }}>Company</div>
          <a href="/privacy" style={{ display: 'block', textDecoration: 'none', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)', padding: '5px 0' }}>Privacy</a>
          <a href="/terms" style={{ display: 'block', textDecoration: 'none', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)', padding: '5px 0' }}>Terms</a>
          <a href="mailto:hello@skapa.agency" style={{ display: 'block', textDecoration: 'none', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--skapa-bark)', padding: '5px 0' }}>hello@skapa.agency</a>
        </div>
      </div>
      <div style={{ maxWidth: 1180, margin: '0 auto', paddingTop: 24, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)' }}>
        <span>© {new Date().getFullYear()} Skapa. AI-powered content studio.</span>
        <span>Instagram · LinkedIn · TikTok</span>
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
        <Why />
        <Pillars />
        <ScrollRevealMedia
          src="/brand/showcase-wide.jpg"
          kicker="Set it, and it runs"
          title="Your brand, beautifully consistent."
          sub="Every post on-brand, every platform, every month — published while you run your business."
        />
        <BrandPricing />
        <ContactSection />
        <Footer />
      </main>
      <LandingCookieBanner />
    </SmoothScroll>
  )
}
