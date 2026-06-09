'use client'

import { useRef, useState, useEffect } from 'react'
import Image from 'next/image'
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion'
import SmoothScroll from './brand/SmoothScroll'
import Wordmark from './brand/Wordmark'
import Magnetic from './brand/Magnetic'
import PhonePipeline from './PhonePipeline'
import BrandPricing from './BrandPricing'
import ContactSection from './ContactSection'
import LandingCookieBanner from './LandingCookieBanner'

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
            <a key={h} href={h} style={{ textDecoration: 'none', color: scrolled ? 'var(--skapa-bark)' : 'rgba(245,242,235,0.72)', transition: 'color 0.3s' }}>{l}</a>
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

// ── Hero ──────────────────────────────────────────────────────────────────────
function Hero() {
  const sectionRef = useRef<HTMLElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end start'] })
  const phoneY = useTransform(scrollYProgress, [0, 1], [0, -55])
  const copyY  = useTransform(scrollYProgress, [0, 1], [0, 30])
  const fade   = useTransform(scrollYProgress, [0, 0.88], [1, 0])

  useEffect(() => {
    const el = glowRef.current
    if (!el) return
    const move = (e: MouseEvent) => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    el.addEventListener('mousemove', move)
    return () => el.removeEventListener('mousemove', move)
  }, [])

  function MaskLine({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
    return (
      <span style={{ display: 'block', overflow: 'hidden', paddingBottom: '0.05em' }}>
        <motion.span style={{ display: 'block' }} initial={{ y: '110%' }} animate={{ y: '0%' }}
          transition={{ duration: 1.1, ease: EASE, delay }}>{children}</motion.span>
      </span>
    )
  }

  return (
    <section ref={sectionRef} style={{ position: 'relative', minHeight: '100svh', background: 'var(--skapa-dark)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Cursor glow */}
      <div ref={glowRef} style={{ position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none', background: 'radial-gradient(680px circle at var(--mx,50%) var(--my,30%), rgba(157,174,159,0.07) 0%, transparent 60%)' }} />

      {/* Subtle dot-grid texture */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 1, pointerEvents: 'none', backgroundImage: 'radial-gradient(circle, rgba(157,174,159,0.06) 1px, transparent 1px)', backgroundSize: '28px 28px' }} />

      {/* Ghost Skapa watermark */}
      <div aria-hidden style={{ position: 'absolute', bottom: '-6%', right: '-3%', fontFamily: 'var(--font-ariata)', fontSize: 'clamp(220px,34vw,540px)', fontWeight: 900, lineHeight: 1, userSelect: 'none', pointerEvents: 'none', zIndex: 1, color: 'transparent', WebkitTextStroke: '1px rgba(157,174,159,0.04)', letterSpacing: '-0.05em' }}>Skapa</div>

      {/* Forest orb top-right */}
      <div aria-hidden style={{ position: 'absolute', top: '8%', right: '6%', width: 520, height: 520, borderRadius: '50%', background: 'radial-gradient(circle, rgba(45,69,48,0.55) 0%, transparent 70%)', filter: 'blur(90px)', pointerEvents: 'none', zIndex: 1 }} />
      {/* Bark orb bottom-left */}
      <div aria-hidden style={{ position: 'absolute', bottom: '12%', left: '-2%', width: 340, height: 340, borderRadius: '50%', background: 'radial-gradient(circle, rgba(94,75,59,0.22) 0%, transparent 70%)', filter: 'blur(80px)', pointerEvents: 'none', zIndex: 1 }} />

      {/* Content */}
      <div className="luxe-grid" style={{ position: 'relative', zIndex: 4, flex: 1, display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', alignItems: 'center', gap: 'clamp(32px,5vw,80px)', maxWidth: 1380, width: '100%', margin: '0 auto', padding: '100px clamp(20px,5vw,60px) 72px' }}>

        {/* Left */}
        <motion.div style={{ y: copyY }}>
          {/* Eyebrow */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 9, marginBottom: 30, padding: '7px 14px 7px 10px', borderRadius: 100, border: '1px solid rgba(157,174,159,0.22)', background: 'rgba(157,174,159,0.07)' }}>
            <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--skapa-sage)', display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>AI content studio</span>
          </motion.div>

          {/* Headline */}
          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(54px,7.8vw,118px)', lineHeight: 0.93, letterSpacing: '-0.044em', color: 'var(--skapa-bg)', margin: 0 }}>
            <MaskLine delay={0.12}>Content that</MaskLine>
            <MaskLine delay={0.26}><span style={{ color: 'var(--skapa-sage)' }}>grows</span> your</MaskLine>
            <MaskLine delay={0.4}>brand.</MaskLine>
          </h1>

          {/* Sub */}
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.62 }}
            style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(15px,1.55vw,19px)', lineHeight: 1.62, color: 'rgba(245,242,235,0.6)', maxWidth: 460, marginTop: 28 }}>
            Strategy, creation, scheduling and publishing — handled end-to-end.
            You approve. Skapa runs the feed.
          </motion.p>

          {/* CTAs */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.78 }}
            style={{ display: 'flex', gap: 14, marginTop: 40, flexWrap: 'wrap', alignItems: 'center' }}>
            <Magnetic strength={0.3}>
              <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-bg)', color: 'var(--skapa-forest)', padding: '16px 32px', borderRadius: 100, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', display: 'inline-block', boxShadow: '0 12px 40px -10px rgba(245,242,235,0.2)' }}>See plans →</a>
            </Magnetic>
            <a href="#how" style={{ textDecoration: 'none', color: 'rgba(245,242,235,0.55)', padding: '16px 6px', fontSize: 15, fontWeight: 400, fontFamily: 'var(--font-body)', borderBottom: '1px solid rgba(245,242,235,0.18)' }}>How it works</a>
          </motion.div>

          {/* Stats */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 1.05 }}
            style={{ display: 'flex', gap: 36, marginTop: 56, flexWrap: 'wrap' }}>
            {[['40', 'posts/mo max'], ['3+', 'platforms'], ['0', 'briefs to write']].map(([n, l]) => (
              <div key={l} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(24px,3vw,42px)', letterSpacing: '-0.05em', color: 'var(--skapa-bg)', lineHeight: 1 }}>{n}</span>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, letterSpacing: '0.08em', color: 'rgba(245,242,235,0.36)', textTransform: 'uppercase' }}>{l}</span>
              </div>
            ))}
          </motion.div>
        </motion.div>

        {/* Right — phone + floating cards */}
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <motion.div style={{ y: phoneY, opacity: fade }}
            initial={{ opacity: 0, scale: 0.88, y: 50 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 1.2, ease: EASE, delay: 0.35 }}>
            <div style={{ position: 'relative', width: 'min(82%, 330px)', aspectRatio: '9/19.5', borderRadius: 40, overflow: 'hidden', boxShadow: '0 90px 130px -30px rgba(0,0,0,0.8), 0 0 0 1px rgba(245,242,235,0.08), inset 0 0 0 1px rgba(255,255,255,0.04)' }}>
              <Image src="/brand/content-phone.jpg" alt="Skapa content on phone" fill priority sizes="(max-width:900px) 80vw, 330px" style={{ objectFit: 'cover' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 55%, rgba(28,36,32,0.5) 100%)', pointerEvents: 'none' }} />
            </div>
          </motion.div>

          {/* Floating: auto-published card (bottom-right) */}
          <motion.div initial={{ opacity: 0, x: 28, y: 14 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 1.2 }}
            style={{ position: 'absolute', bottom: '18%', right: '-4%', background: 'rgba(20,30,22,0.76)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(157,174,159,0.2)', borderRadius: 16, padding: '14px 18px', minWidth: 186, boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
              <motion.span animate={{ opacity: [1, 0.35, 1] }} transition={{ duration: 2, repeat: Infinity }}
                style={{ width: 7, height: 7, borderRadius: '50%', background: '#5fcc73', display: 'inline-block', flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(157,174,159,0.85)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Auto-published</span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 17, color: 'var(--skapa-bg)', letterSpacing: '-0.02em' }}>Post live on IG</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(245,242,235,0.42)', marginTop: 3 }}>Today · 09:00 · 412 likes</div>
          </motion.div>

          {/* Floating: posts this month (top-left) */}
          <motion.div initial={{ opacity: 0, x: -22, y: -14 }} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 1.4 }}
            style={{ position: 'absolute', top: '12%', left: '-5%', background: 'rgba(20,30,22,0.76)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid rgba(157,174,159,0.2)', borderRadius: 14, padding: '12px 16px', boxShadow: '0 16px 50px rgba(0,0,0,0.38)' }}>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(157,174,159,0.75)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>This month</div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 32, letterSpacing: '-0.05em', color: 'var(--skapa-bg)', lineHeight: 1 }}>20</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(245,242,235,0.42)', marginTop: 2 }}>posts created</div>
          </motion.div>
        </div>
      </div>

      {/* Scroll cue */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 1.5 }}
        style={{ position: 'relative', zIndex: 4, paddingBottom: 32, textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.25)' }}>
        <motion.div animate={{ y: [0, 8, 0] }} transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}>Scroll ↓</motion.div>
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
      {/* Row 1 — outline, scrolls left */}
      <div className="skapa-ticker-l" style={{ display: 'flex', whiteSpace: 'nowrap', marginBottom: 4, animation: 'skapa-scroll-l 26s linear infinite' }}>
        {[0, 1].map(k => <span key={k} style={{ ...shared, color: 'transparent', WebkitTextStroke: '1.5px var(--skapa-linen)' }}>{row1}</span>)}
      </div>
      {/* Row 2 — filled, scrolls right */}
      <div className="skapa-ticker-r" style={{ display: 'flex', whiteSpace: 'nowrap', animation: 'skapa-scroll-r 32s linear infinite' }}>
        {[0, 1].map(k => <span key={k} style={{ ...shared, color: 'var(--skapa-linen)' }}>{row2}</span>)}
      </div>
    </div>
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
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>How it&apos;s different</span>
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

// ── Showcase filmstrip ────────────────────────────────────────────────────────
function Showcase() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const x = useTransform(scrollYProgress, [0, 1], ['2%', '-10%'])

  const images = [
    { src: '/brand/hero-studio.jpg',  ar: '4/5',  label: 'Brand shoot' },
    { src: '/brand/hero-still.jpg',   ar: '3/4',  label: 'Product still' },
    { src: '/brand/content-phone.jpg',ar: '4/5',  label: 'Social post' },
    { src: '/brand/showcase-wide.jpg',ar: '16/10',label: 'Campaign' },
    { src: '/brand/texture-silk.jpg', ar: '4/5',  label: 'Brand texture' },
    { src: '/brand/hero-studio.jpg',  ar: '3/4',  label: 'Studio' },
  ]

  return (
    <div ref={ref} style={{ background: 'var(--skapa-dark)', padding: 'clamp(60px,8vh,100px) 0', overflow: 'hidden' }}>
      <div style={{ padding: '0 clamp(20px,5vw,60px)', marginBottom: 'clamp(28px,4vh,44px)' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>The work</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(32px,5vw,64px)', letterSpacing: '-0.04em', lineHeight: 0.97, color: 'var(--skapa-bg)', margin: '12px 0 0', maxWidth: '16ch' }}>
          Every month, a full feed.
        </h2>
      </div>
      <motion.div style={{ x, display: 'flex', gap: 'clamp(12px,1.5vw,20px)', paddingLeft: 'clamp(20px,5vw,60px)' }}>
        {images.map((img, i) => (
          <div key={i} style={{ flexShrink: 0, width: img.ar.startsWith('16') ? 'clamp(240px,36vw,460px)' : 'clamp(180px,22vw,290px)', aspectRatio: img.ar, borderRadius: 16, overflow: 'hidden', position: 'relative' }}>
            <Image src={img.src} alt={img.label} fill sizes="300px" style={{ objectFit: 'cover' }} />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(28,36,32,0.7) 0%, transparent 52%)', display: 'flex', alignItems: 'flex-end', padding: '14px 16px' }}>
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(245,242,235,0.6)', letterSpacing: '0.05em' }}>{img.label}</span>
            </div>
          </div>
        ))}
        <div style={{ flexShrink: 0, width: 40 }} />
      </motion.div>
    </div>
  )
}

// ── Pillars ───────────────────────────────────────────────────────────────────
function Pillars() {
  const items = [
    ['01', 'Professional', 'The technology stays invisible — your brand stays front and centre, looking like a world-class agency ran it.'],
    ['02', 'Efficient', 'Smart pipelines handle the whole content lifecycle. What once needed a team takes a fraction of the time.'],
    ['03', 'Accessible', 'Professional content management without the agency overhead — made possible through process, not by cutting quality.'],
    ['04', 'Nordic', 'Minimal and purposeful. Clean design, direct communication, no noise. Quality over quantity, always.'],
    ['05', 'Consistent', 'The same brand voice, every post, every platform, every month — and it sharpens as it learns what you approve.'],
  ]
  return (
    <section id="why" style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', padding: 'clamp(80px,12vh,140px) clamp(20px,5vw,60px)', borderTop: '1px solid rgba(245,242,235,0.07)' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div style={{ marginBottom: 'clamp(48px,6vh,72px)' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>What guides every post</span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(36px,5.5vw,76px)', lineHeight: 0.96, letterSpacing: '-0.04em', margin: '14px 0 0', maxWidth: '18ch' }}>
            Agency quality. Without the agency.
          </h2>
        </div>
        {items.map(([n, t, d], i) => (
          <motion.div key={t}
            initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.65, ease: EASE, delay: i * 0.06 }}
            style={{ display: 'grid', gridTemplateColumns: '52px 1fr', gap: 'clamp(16px,3.5vw,52px)', alignItems: 'baseline', padding: 'clamp(20px,2.8vw,30px) 0', borderTop: '1px solid rgba(245,242,235,0.08)' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 500, fontSize: 13, color: 'rgba(157,174,159,0.5)', letterSpacing: '0.06em' }}>{n}</span>
            <div className="pillar-row" style={{ display: 'grid', gridTemplateColumns: '0.65fr 1.35fr', gap: 'clamp(14px,3vw,48px)', alignItems: 'baseline' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(22px,2.6vw,36px)', letterSpacing: '-0.025em', margin: 0 }}>{t}</h3>
              <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.4vw,16px)', lineHeight: 1.65, color: 'rgba(245,242,235,0.54)', margin: 0 }}>{d}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

// ── Pricing transition band ───────────────────────────────────────────────────
function PricingBand() {
  return (
    <div style={{ background: 'var(--skapa-bg)', padding: 'clamp(36px,5vh,56px) clamp(20px,5vw,60px) 0', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3em', lineHeight: 1 }}>
        <span aria-hidden style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(80px,16vw,220px)', letterSpacing: '-0.06em', color: 'transparent', WebkitTextStroke: '1.5px var(--skapa-linen)', userSelect: 'none', display: 'block' }}>Plans</span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(13px,1.3vw,16px)', color: 'var(--skapa-slate)', letterSpacing: '0.02em', paddingBottom: '0.2em' }}>cancel anytime</span>
      </div>
    </div>
  )
}

// ── Footer ────────────────────────────────────────────────────────────────────
function FooterV2() {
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
export default function LandingPageV2({ dashboardUrl = null }: { dashboardUrl?: string | null }) {
  return (
    <SmoothScroll>
      <div id="top" />
      <NavV2 dashboardUrl={dashboardUrl} />
      <main>
        <Hero />
        <DualTicker />
        <Features />
        {/* anchor for #how nav link, placed before PhonePipeline which also has id="how" */}
        <div id="how-anchor" style={{ position: 'relative', top: -72 }} />
        <PhonePipeline />
        <Showcase />
        <Pillars />
        <PricingBand />
        <BrandPricing />
        <ContactSection />
        <FooterV2 />
      </main>
      <LandingCookieBanner />
    </SmoothScroll>
  )
}
