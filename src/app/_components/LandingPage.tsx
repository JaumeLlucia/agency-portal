'use client'

import { useRef, useState, useEffect } from 'react'
import { motion, useMotionValue, useSpring, useTransform, useScroll, AnimatePresence } from 'framer-motion'
import Image from 'next/image'
import { Spotlight } from '@/components/ui/spotlight'
import SmoothScroll from './brand/SmoothScroll'
import Wordmark from './brand/Wordmark'
import Magnetic from './brand/Magnetic'
import PhonePipeline from './PhonePipeline'
import ContentShowcase from './ContentShowcase'
import AILearning from './AILearning'
import BrandPricing from './BrandPricing'
import ContactSection from './ContactSection'
import LandingCookieBanner from './LandingCookieBanner'

const EASE = [0.16, 1, 0.3, 1] as const

// ── Nav ───────────────────────────────────────────────────────────────────────
function Nav({ dashboardUrl }: { dashboardUrl: string | null }) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen]         = useState(false)

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 60)
    h()
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  const cta = dashboardUrl ? ['Dashboard', dashboardUrl] : ['Get started', '/#pricing']
  const links = [['How it works','#how'],['Pricing','#pricing'],['Contact','#contact']] as const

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
          <Wordmark size={28} />
        </a>
        <nav className="hide-sm" style={{ display: 'flex', alignItems: 'center', gap: 'clamp(18px,2.5vw,32px)', fontFamily: 'var(--font-body)', fontSize: 14 }}>
          {links.map(([l,h]) => (
            <a key={h} href={h} style={{ textDecoration: 'none', color: 'var(--skapa-bark)', transition: 'color 0.3s' }}>{l}</a>
          ))}
          <Magnetic strength={0.4}>
            <a href={cta[1]} style={{ textDecoration: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '10px 22px', borderRadius: 100, fontSize: 13.5, fontWeight: 500, display: 'inline-block' }}>{cta[0]}</a>
          </Magnetic>
        </nav>
        <button className="show-sm" onClick={() => setOpen(true)} aria-label="Menu"
          style={{ display: 'none', background: 'none', border: 'none', cursor: 'pointer', padding: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {[0,1].map(i => <span key={i} style={{ width: 22, height: 2, background: 'var(--skapa-forest)', borderRadius: 2, display: 'block' }} />)}
          </div>
        </button>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'var(--skapa-dark)', display: 'flex', flexDirection: 'column', padding: '24px clamp(20px,5vw,56px)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Wordmark size={28} style={{ filter: 'brightness(0) invert(1) sepia(0.3) saturate(0.5) brightness(1.3)' }} />
              <button onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--skapa-bg)', fontSize: 30, cursor: 'pointer', lineHeight: 1 }}>×</button>
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 0, marginTop: 'auto', marginBottom: 'auto' }}>
              {links.map(([l,h],i) => (
                <motion.a key={h} href={h} onClick={() => setOpen(false)}
                  initial={{ opacity: 0, x: -22 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08*i, ease: EASE }}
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

// ── Hero — LuxeHero base + floating engagement cards ─────────────────────────
function Hero() {
  const ref = useRef<HTMLElement>(null)

  const px = useMotionValue(0), py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 50, damping: 18 })
  const sy = useSpring(py, { stiffness: 50, damping: 18 })
  const phoneX = useTransform(sx, [-1,1], [-18, 18])
  const phoneY = useTransform(sy, [-1,1], [-12, 12])
  const headX  = useTransform(sx, [-1,1], [5, -5])

  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start','end start'] })
  const mediaScroll = useTransform(scrollYProgress, [0,1], [0,-80])
  const fadeOut     = useTransform(scrollYProgress, [0,0.82], [1,0])

  function onMove(e: React.PointerEvent) {
    const r = ref.current?.getBoundingClientRect(); if (!r) return
    px.set(((e.clientX - r.left) / r.width) * 2 - 1)
    py.set(((e.clientY - r.top) / r.height) * 2 - 1)
  }

  function MaskLine({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
    return (
      <span style={{ display: 'block', overflow: 'hidden', paddingBottom: '0.06em' }}>
        <motion.span style={{ display: 'block' }} initial={{ y: '115%' }} animate={{ y: '0%' }}
          transition={{ duration: 1.05, ease: EASE, delay }}>{children}</motion.span>
      </span>
    )
  }

  return (
    <section ref={ref} onPointerMove={onMove}
      style={{ position: 'relative', minHeight: '100svh', background: 'var(--skapa-bg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <Spotlight size={460} />

      <div className="luxe-grid" style={{ position: 'relative', zIndex: 4, flex: 1, display: 'grid', gridTemplateColumns: '1.05fr 0.95fr', alignItems: 'center', gap: 'clamp(24px,4vw,72px)', maxWidth: 1280, width: '100%', margin: '0 auto', padding: '0 clamp(20px,5vw,56px)' }}>

        {/* Left — copy */}
        <div>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.4 }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 26, fontWeight: 500 }}>
            <motion.span animate={{ opacity: [1,0.3,1] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'inline-block', flexShrink: 0 }} />
            AI content studio
          </motion.span>

          <motion.h1 style={{ x: headX, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(46px,6.6vw,108px)', lineHeight: 0.96, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', margin: 0 }}>
            <MaskLine delay={0.12}>Content that</MaskLine>
            <MaskLine delay={0.24}><span style={{ color: 'var(--skapa-bark)' }}>grows</span> your</MaskLine>
            <MaskLine delay={0.36}>brand.</MaskLine>
          </motion.h1>

          <motion.p initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.6 }}
            style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(15px,1.5vw,18px)', lineHeight: 1.65, color: 'var(--skapa-fg)', maxWidth: 440, marginTop: 28 }}>
            We plan it, create it, and post it — captions, images, carousels and reels,
            all in your brand&apos;s voice. You stay in control; we do the work.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.76 }}
            style={{ display: 'flex', gap: 14, marginTop: 36, flexWrap: 'wrap', alignItems: 'center' }}>
            <Magnetic strength={0.35}>
              <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '17px 32px', borderRadius: 100, fontSize: 15, fontWeight: 500, fontFamily: 'var(--font-body)', display: 'inline-block', boxShadow: '0 14px 36px rgba(45,69,48,0.26)' }}>See plans →</a>
            </Magnetic>
            <a href="#how" style={{ textDecoration: 'none', color: 'var(--skapa-forest)', padding: '17px 8px', fontSize: 15, fontWeight: 500, fontFamily: 'var(--font-body)', borderBottom: '1px solid var(--skapa-border)' }}>How it works</a>
          </motion.div>

          {/* Feature chips — key differentiators, scannable */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.1, delay: 1.05 }}
            style={{ display: 'flex', gap: 10, marginTop: 38, flexWrap: 'wrap' }}>
            {['No briefs. Ever.', 'Learns with every approval.', 'Posts itself.'].map((f,i) => (
              <motion.span key={f} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.1 + i * 0.1, ease: EASE }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 14px', background: 'rgba(45,69,48,0.06)', border: '1px solid rgba(45,69,48,0.12)', borderRadius: 100, fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-forest)', letterSpacing: '0.01em' }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--skapa-forest)', flexShrink: 0 }} />
                {f}
              </motion.span>
            ))}
          </motion.div>
        </div>

        {/* Right — phone with magnetic parallax + floating engagement cards */}
        <motion.div style={{ position: 'relative', height: 'min(78vh, 640px)', y: mediaScroll, opacity: fadeOut, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* Phone */}
          <motion.div style={{ position: 'relative', x: phoneX, y: phoneY, width: 'min(82%,360px)', aspectRatio: '9/16', borderRadius: 30, overflow: 'hidden', boxShadow: '0 60px 100px -34px rgba(28,36,32,0.4)' }}
            initial={{ opacity: 0, scale: 0.94, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 1.1, ease: EASE, delay: 0.3 }}>
            <Image src="/brand/content-phone.jpg" alt="Skapa-generated content on a phone" fill priority sizes="(max-width:900px) 78vw, 360px" style={{ objectFit: 'cover' }} />
          </motion.div>

          {/* Floating: auto-published status */}
          <motion.div initial={{ opacity: 0, x: 28, y: 14 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 1.25 }}
            style={{ position: 'absolute', bottom: '20%', right: '-2%', background: 'rgba(20,30,22,0.82)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(157,174,159,0.22)', borderRadius: 16, padding: '14px 18px', minWidth: 190, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
              <motion.span animate={{ opacity: [1,0.35,1] }} transition={{ duration: 2, repeat: Infinity }}
                style={{ width: 7, height: 7, borderRadius: '50%', background: '#5fcc73', display: 'inline-block', flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(157,174,159,0.85)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Auto-published</span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 17, color: 'var(--skapa-bg)', letterSpacing: '-0.02em' }}>Post live on IG</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(245,242,235,0.42)', marginTop: 3 }}>Today · 09:00 · 412 likes</div>
          </motion.div>

          {/* Floating: posts this month */}
          <motion.div initial={{ opacity: 0, x: -22, y: -14 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 1.45 }}
            style={{ position: 'absolute', top: '14%', left: '-3%', background: 'rgba(20,30,22,0.82)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(157,174,159,0.22)', borderRadius: 14, padding: '12px 16px', boxShadow: '0 16px 50px rgba(0,0,0,0.18)' }}>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(157,174,159,0.75)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>This month</div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 32, letterSpacing: '-0.05em', color: 'var(--skapa-bg)', lineHeight: 1 }}>20</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(245,242,235,0.42)', marginTop: 2 }}>posts created</div>
          </motion.div>

          {/* Floating: learning indicator */}
          <motion.div initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, ease: EASE, delay: 1.7 }}
            style={{ position: 'absolute', bottom: '7%', left: '6%', background: 'rgba(20,30,22,0.82)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(157,174,159,0.22)', borderRadius: 12, padding: '10px 14px', boxShadow: '0 12px 36px rgba(0,0,0,0.18)' }}>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 10, color: 'rgba(157,174,159,0.7)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>Brand model</div>
            <div style={{ display: 'flex', gap: 3 }}>
              {[100,100,100,100,82].map((w,i) => (
                <div key={i} style={{ height: 4, width: 18, borderRadius: 2, background: i < 4 ? 'var(--skapa-sage)' : 'rgba(157,174,159,0.25)' }} />
              ))}
            </div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 10, color: 'rgba(245,242,235,0.45)', marginTop: 5 }}>Learning from 3 approvals</div>
          </motion.div>
        </motion.div>
      </div>

      {/* Scroll cue */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 1.2 }}
        style={{ position: 'relative', zIndex: 4, textAlign: 'center', paddingBottom: 26, fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--skapa-slate)' }}>
        <motion.div animate={{ y: [0,7,0] }} transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}>↓</motion.div>
      </motion.div>
    </section>
  )
}

// ── Dual ticker ───────────────────────────────────────────────────────────────
function DualTicker() {
  const row1 = 'Captions · Images · Carousels · Reels · Strategy · Auto Publish · '
  const row2 = 'Brand Voice · Content Calendar · Monthly Plan · Posted For You · '
  const shared: React.CSSProperties = { fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(38px,5.8vw,76px)', letterSpacing: '-0.035em', paddingRight: '1.5em', flexShrink: 0 }
  return (
    <div style={{ background: 'var(--skapa-bg)', padding: '32px 0', overflow: 'hidden', borderTop: '1px solid var(--skapa-border)', borderBottom: '1px solid var(--skapa-border)' }}>
      <div className="skapa-ticker-l" style={{ display: 'flex', whiteSpace: 'nowrap', marginBottom: 4, animation: 'skapa-scroll-l 26s linear infinite' }}>
        {[0,1].map(k => <span key={k} style={{ ...shared, color: 'transparent', WebkitTextStroke: '1.5px var(--skapa-linen)' }}>{row1}</span>)}
      </div>
      <div className="skapa-ticker-r" style={{ display: 'flex', whiteSpace: 'nowrap', animation: 'skapa-scroll-r 32s linear infinite' }}>
        {[0,1].map(k => <span key={k} style={{ ...shared, color: 'var(--skapa-linen)' }}>{row2}</span>)}
      </div>
    </div>
  )
}

// ── Footer ────────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer style={{ background: 'var(--skapa-bg)', padding: 'clamp(56px,8vh,90px) clamp(20px,5vw,60px) 40px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 28, paddingBottom: 36, borderBottom: '1px solid var(--skapa-border)' }}>
          <div>
            <Wordmark size={30} />
            <p style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 22, color: 'var(--skapa-bark)', marginTop: 14, letterSpacing: '-0.02em' }}>Built to create.</p>
          </div>
          <nav style={{ display: 'flex', gap: 'clamp(18px,3vw,32px)', flexWrap: 'wrap', fontFamily: 'var(--font-body)', fontSize: 14 }}>
            {[['How it works','#how'],['Pricing','#pricing'],['Contact','#contact'],['Privacy','/privacy'],['Terms','/terms']].map(([l,h]) => (
              <a key={h} href={h} style={{ textDecoration: 'none', color: 'var(--skapa-bark)' }}>{l}</a>
            ))}
          </nav>
        </div>
        <div style={{ paddingTop: 22, fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)' }}>
          © {new Date().getFullYear()} Skapa — AI-powered content studio.
        </div>
      </div>
    </footer>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function LandingPage({ dashboardUrl = null }: { dashboardUrl?: string | null }) {
  return (
    <SmoothScroll>
      <div id="top" />
      <Nav dashboardUrl={dashboardUrl} />
      <main>
        <Hero />
        <DualTicker />
        <PhonePipeline />
        <ContentShowcase />
        <AILearning />
        <BrandPricing />
        <ContactSection />
        <Footer />
      </main>
      <LandingCookieBanner />
    </SmoothScroll>
  )
}
