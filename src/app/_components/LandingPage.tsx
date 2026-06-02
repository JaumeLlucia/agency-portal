'use client'

import { useRef, useState, useEffect } from 'react'
import { motion, useInView, useScroll, useTransform } from 'framer-motion'
import styles from '../landing.module.css'
import LandingCookieBanner from './LandingCookieBanner'

// ── Design tokens ────────────────────────────────────────────────────────
const T = {
  bg:      'oklch(97% 0.008 75)',
  bgAlt:   'oklch(93.5% 0.011 75)',
  dark:    'oklch(14% 0.008 60)',
  fg:      'oklch(14% 0.008 60)',
  muted:   'oklch(46% 0.02 60)',
  subtle:  'oklch(62% 0.015 60)',
  accent:  'oklch(52% 0.14 35)',
  sage:    'oklch(50% 0.09 145)',
  border:  'oklch(84% 0.012 75)',
  white:   '#FFFFFF',
}
const FD = "var(--font-fraunces, Georgia, 'Times New Roman', serif)"
const FB = "var(--font-bricolage, system-ui, -apple-system, sans-serif)"

// ── Framer variants ──────────────────────────────────────────────────────
const charContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.028, delayChildren: 0.05 } },
}
const charItem = {
  hidden:  { y: 72, opacity: 0, rotate: 2 },
  visible: { y: 0, opacity: 1, rotate: 0,
    transition: { type: 'spring' as const, damping: 14, stiffness: 200 } },
}
const fadeUp = {
  hidden:  { y: 32, opacity: 0 },
  visible: { y: 0, opacity: 1, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
}

// ── Helpers ──────────────────────────────────────────────────────────────
function Chars({ text, style }: { text: string; style?: React.CSSProperties }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })
  return (
    <motion.span ref={ref} variants={charContainer} initial="hidden" animate={inView ? 'visible' : 'hidden'}
      style={{ display: 'inline', ...style }}>
      {text.split('').map((c, i) => (
        <motion.span key={i} variants={charItem}
          style={{ display: 'inline-block', whiteSpace: c === ' ' ? 'pre' : undefined }}>
          {c === ' ' ? ' ' : c}
        </motion.span>
      ))}
    </motion.span>
  )
}

function Reveal({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: React.CSSProperties }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  return (
    <motion.div ref={ref} variants={fadeUp} initial="hidden"
      animate={inView ? 'visible' : 'hidden'}
      transition={{ delay }}
      style={style}>
      {children}
    </motion.div>
  )
}

// ── Phone mockup ─────────────────────────────────────────────────────────
function PhoneScreen({ phase }: { phase: number }) {
  const phoneW = 260, phoneH = 520
  const screenX = 14, screenY = 48, screenW = 232, screenH = 438

  const phases = [
    // Phase 0: Brief intake
    <g key="p0">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill="oklch(97% 0.008 75)" />
      <text x={screenX + 16} y={screenY + 28} fill="oklch(52% 0.14 35)" fontSize="14" fontWeight="600" fontFamily="Georgia, serif">Skapa</text>
      <text x={screenX + 16} y={screenY + 66} fill="oklch(46% 0.02 60)" fontSize="11">Tell us about your brand</text>
      <rect x={screenX + 10} y={screenY + 76} width={screenW - 20} height={72} rx="10" fill="oklch(93.5% 0.011 75)" />
      <text x={screenX + 20} y={screenY + 96} fill="oklch(14% 0.008 60)" fontSize="10">We&apos;re a premium wellness brand.</text>
      <text x={screenX + 20} y={screenY + 110} fill="oklch(14% 0.008 60)" fontSize="10">Clean aesthetics, modern lifestyle.</text>
      <text x={screenX + 20} y={screenY + 124} fill="oklch(52% 0.14 35)" fontSize="10">Our audience is 28–45, aspirational...</text>
      <rect x={screenX + 10} y={screenY + 158} width={screenW - 20} height={32} rx="10" fill="oklch(52% 0.14 35)" />
      <text x={screenX + screenW / 2} y={screenY + 179} fill="white" fontSize="11" textAnchor="middle">Analysing your brand...</text>
      <circle cx={screenX + 28} cy={screenY + 216} r={3} fill="oklch(84% 0.012 75)" />
      <text x={screenX + 36} y={screenY + 220} fill="oklch(84% 0.012 75)" fontSize="9">Brand voice · Content pillars · Audience</text>
      <circle cx={screenX + 28} cy={screenY + 234} r={3} fill="oklch(84% 0.012 75)" />
      <text x={screenX + 36} y={screenY + 238} fill="oklch(84% 0.012 75)" fontSize="9">Visual style · Tone guidelines</text>
      <circle cx={screenX + 28} cy={screenY + 252} r={3} fill="oklch(84% 0.012 75)" />
      <text x={screenX + 36} y={screenY + 256} fill="oklch(84% 0.012 75)" fontSize="9">Competitor context · CTAs</text>
    </g>,

    // Phase 1: Calendar generation
    <g key="p1">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill="oklch(97% 0.008 75)" />
      <text x={screenX + 16} y={screenY + 28} fill="oklch(14% 0.008 60)" fontSize="12" fontWeight="600">Creating your content plan</text>
      <text x={screenX + screenW / 2} y={screenY + 80} fill="oklch(46% 0.02 60)" fontSize="10" textAnchor="middle">June 2026 — Content Calendar</text>
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
        <g key={i}>
          <rect x={screenX + 12 + (i % 4) * 56} y={screenY + 90 + Math.floor(i / 4) * 48}
            width={50} height={40} rx="6"
            fill={i < 3 ? 'oklch(52% 0.14 35)' : i < 6 ? 'oklch(93.5% 0.011 75)' : 'oklch(89% 0.01 75)'}
            opacity={i >= 6 ? 0.5 : 1} />
          <text x={screenX + 12 + (i % 4) * 56 + 25} y={screenY + 90 + Math.floor(i / 4) * 48 + 14}
            fill={i < 3 ? '#fff' : 'oklch(62% 0.015 60)'} fontSize="9" textAnchor="middle">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Mon', 'Tue', 'Wed'][i]}
          </text>
          <text x={screenX + 12 + (i % 4) * 56 + 25} y={screenY + 90 + Math.floor(i / 4) * 48 + 26}
            fill={i < 3 ? '#fff' : 'oklch(46% 0.02 60)'} fontSize="8" textAnchor="middle">
            {['Post', 'Story', 'Reel', 'Carousel', 'Post', '...', '...', '...'][i]}
          </text>
        </g>
      ))}
      <rect x={screenX + 10} y={screenY + 300} width={screenW - 20} height={3} rx="2" fill="oklch(89% 0.01 75)" />
      <rect x={screenX + 10} y={screenY + 300} width={(screenW - 20) * 0.68} height={3} rx="2" fill="oklch(52% 0.14 35)" />
      <text x={screenX + 16} y={screenY + 322} fill="oklch(46% 0.02 60)" fontSize="10">Generating captions · images · briefs...</text>
    </g>,

    // Phase 2: Ready for review
    <g key="p2">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill="oklch(97% 0.008 75)" />
      <text x={screenX + 16} y={screenY + 28} fill="oklch(14% 0.008 60)" fontSize="12" fontWeight="600">Ready for review</text>
      <rect x={screenX + screenW - 80} y={screenY + 18} width={72} height={18} rx="9" fill="oklch(52% 0.14 35)" />
      <text x={screenX + screenW - 44} y={screenY + 30} fill="white" fontSize="9" textAnchor="middle">3 items ready</text>
      <rect x={screenX + 10} y={screenY + 54} width={screenW - 20} height={130} rx="10" fill="oklch(72% 0.05 70)" />
      <text x={screenX + screenW / 2} y={screenY + 124} fill="oklch(97% 0.008 75)" fontSize="11" textAnchor="middle" fontStyle="italic">Brand image goes here</text>
      <text x={screenX + 16} y={screenY + 208} fill="oklch(14% 0.008 60)" fontSize="10" fontWeight="600">yourbrand</text>
      <text x={screenX + 16} y={screenY + 224} fill="oklch(14% 0.008 60)" fontSize="10">The future is well-designed. 🖤</text>
      <text x={screenX + 16} y={screenY + 240} fill="oklch(14% 0.008 60)" fontSize="10">Drop this week&apos;s collection before it&apos;s gone.</text>
      <text x={screenX + 16} y={screenY + 258} fill="oklch(52% 0.14 35)" fontSize="10">#style #brand #newarrival</text>
      <line x1={screenX + 10} y1={screenY + 272} x2={screenX + screenW - 10} y2={screenY + 272} stroke="oklch(84% 0.012 75)" strokeWidth="0.5" />
      <text x={screenX + 16} y={screenY + 290} fill="oklch(62% 0.015 60)" fontSize="9">✓ Approve   ✎ Revise   ✕ Discard</text>
    </g>,

    // Phase 3: Published
    <g key="p3">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill="oklch(97% 0.008 75)" />
      <text x={screenX + 16} y={screenY + 28} fill="oklch(50% 0.09 145)" fontSize="12" fontWeight="600">✓ Published automatically</text>
      <rect x={screenX + 10} y={screenY + 54} width={screenW - 20} height={130} rx="10" fill="oklch(72% 0.05 70)" />
      <text x={screenX + screenW / 2} y={screenY + 124} fill="oklch(97% 0.008 75)" fontSize="11" textAnchor="middle" fontStyle="italic">Live on Instagram</text>
      <text x={screenX + 16} y={screenY + 208} fill="oklch(14% 0.008 60)" fontSize="10" fontWeight="600">yourbrand</text>
      <text x={screenX + 16} y={screenY + 224} fill="oklch(14% 0.008 60)" fontSize="10">The future is well-designed. 🖤</text>
      <text x={screenX + 16} y={screenY + 256} fill="oklch(62% 0.015 60)" fontSize="10">❤  412   💬 31   ↗ 3,840 reached</text>
      <rect x={screenX + 10} y={screenY + 276} width={screenW - 20} height={26} rx="8" fill="oklch(50% 0.09 145 / 0.12)" />
      <text x={screenX + screenW / 2} y={screenY + 293} fill="oklch(50% 0.09 145)" fontSize="10" textAnchor="middle" fontWeight="500">Auto-published · 09:00 this morning</text>
    </g>,
  ]

  return (
    <svg viewBox={`0 0 ${phoneW} ${phoneH}`} fill="none" xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: '280px', filter: 'drop-shadow(0 40px 80px oklch(14% 0.008 60 / 0.22))' }}>
      <rect x="0" y="0" width={phoneW} height={phoneH} rx="36" fill="oklch(14% 0.008 60)" />
      <rect x={screenX} y={screenY} width={screenW} height={screenH} rx="6" fill="oklch(97% 0.008 75)" />
      <rect x="104" y="14" width="52" height="18" rx="9" fill="oklch(10% 0.005 60)" />
      <rect x={phoneW - 6} y="120" width="6" height="44" rx="3" fill="oklch(20% 0.008 60)" />
      <rect x={phoneW - 6} y="178" width="6" height="66" rx="3" fill="oklch(20% 0.008 60)" />
      <rect x="105" y={phoneH - 16} width="50" height="4" rx="2" fill="oklch(40% 0.008 60)" />
      {phases.map((p, i) => (
        <motion.g key={i} initial={{ opacity: 0 }}
          animate={{ opacity: phase === i ? 1 : 0 }}
          transition={{ duration: 0.4, ease: 'easeInOut' }}>
          {p}
        </motion.g>
      ))}
    </svg>
  )
}

// ── Nav ──────────────────────────────────────────────────────────────────
function Nav({ dashboardUrl }: { dashboardUrl?: string | null }) {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 48)
    window.addEventListener('scroll', fn, { passive: true })
    return () => window.removeEventListener('scroll', fn)
  }, [])

  const navLinks = [
    { label: 'How it works', href: '#sequence' },
    { label: 'Pricing', href: '#pricing' },
    { label: 'Contact', href: '#contact' },
  ]

  return (
    <nav className={`${styles.nav} ${scrolled ? styles.navScrolled : ''}`}
      style={{ fontFamily: FB }}>
      <a href="/" style={{ fontFamily: FD, fontSize: '22px', color: T.accent, textDecoration: 'none', letterSpacing: '-0.3px' }}>
        Skapa
      </a>

      {/* Desktop */}
      <div className={styles.desktopNav} style={{ display: 'flex', gap: '32px', alignItems: 'center' }}>
        {navLinks.map(({ label, href }) => (
          <a key={label} href={href}
            style={{ fontSize: '14px', color: T.muted, textDecoration: 'none', transition: 'color 0.15s' }}
            onMouseEnter={e => (e.currentTarget.style.color = T.fg)}
            onMouseLeave={e => (e.currentTarget.style.color = T.muted)}>
            {label}
          </a>
        ))}

        {dashboardUrl ? (
          // Logged-in: show a single "Open dashboard" CTA
          <a href={dashboardUrl} style={{
            fontSize: '14px', fontWeight: '500', color: T.white, textDecoration: 'none',
            padding: '8px 20px', background: T.accent, borderRadius: '8px',
            transition: 'opacity 0.18s',
          }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
            Open dashboard →
          </a>
        ) : (
          // Logged-out: Log in + Get started
          <>
            <a href="/login" style={{
              fontSize: '14px', color: T.fg, textDecoration: 'none',
              padding: '8px 20px', border: `1px solid ${T.border}`, borderRadius: '8px',
              transition: 'background 0.18s, color 0.18s, border-color 0.18s',
            }}
              onMouseEnter={e => { e.currentTarget.style.background = T.fg; e.currentTarget.style.color = T.bg }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = T.fg }}>
              Log in
            </a>
            <a href="#pricing" style={{
              fontSize: '14px', fontWeight: '500', color: T.white, textDecoration: 'none',
              padding: '8px 20px', background: T.accent, borderRadius: '8px',
              transition: 'opacity 0.18s',
            }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
              Get started
            </a>
          </>
        )}
      </div>

      {/* Mobile hamburger */}
      <button
        className={styles.mobileMenuBtn}
        onClick={() => setMenuOpen(o => !o)}
        aria-label="Toggle menu"
        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '8px', color: T.fg }}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          {menuOpen ? (
            <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          ) : (
            <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          )}
        </svg>
      </button>

      {/* Mobile menu */}
      {menuOpen && (
        <div style={{
          position: 'fixed', top: '64px', left: 0, right: 0, background: T.bg,
          borderBottom: `1px solid ${T.border}`, padding: '20px 24px 28px',
          zIndex: 99, display: 'flex', flexDirection: 'column', gap: '4px',
        }}>
          {navLinks.map(({ label, href }) => (
            <a key={label} href={href} onClick={() => setMenuOpen(false)}
              style={{ fontSize: '16px', color: T.fg, textDecoration: 'none', padding: '12px 0', borderBottom: `1px solid ${T.border}` }}>
              {label}
            </a>
          ))}
          <div style={{ display: 'flex', gap: '12px', paddingTop: '20px' }}>
            {dashboardUrl ? (
              <a href={dashboardUrl} style={{
                flex: 1, textAlign: 'center', fontSize: '14px', fontWeight: '500', color: T.white,
                padding: '12px', background: T.accent, borderRadius: '8px', textDecoration: 'none',
              }}>
                Open dashboard →
              </a>
            ) : (
              <>
                <a href="/login" style={{
                  flex: 1, textAlign: 'center', fontSize: '14px', color: T.fg,
                  padding: '12px', border: `1px solid ${T.border}`, borderRadius: '8px', textDecoration: 'none',
                }}>Log in</a>
                <a href="#pricing" onClick={() => setMenuOpen(false)} style={{
                  flex: 1, textAlign: 'center', fontSize: '14px', fontWeight: '500', color: T.white,
                  padding: '12px', background: T.accent, borderRadius: '8px', textDecoration: 'none',
                }}>Get started</a>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}

// ── Hero ─────────────────────────────────────────────────────────────────
const CONTENT_TYPES = ['Posts', 'Carousels', 'Reels', 'Stories', 'LinkedIn']

function Hero() {
  return (
    <section style={{
      minHeight: '100vh', background: T.bg, paddingTop: '64px',
      display: 'grid', gridTemplateColumns: '1fr 1fr',
      alignItems: 'center', fontFamily: FB,
    }} className={styles.heroSection}>
      {/* Left: text */}
      <div style={{ padding: 'clamp(48px,6vw,96px) clamp(24px,4vw,56px) 64px clamp(24px,5vw,80px)' }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.5 }}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '8px',
            fontSize: '11px', letterSpacing: '2.5px', textTransform: 'uppercase',
            color: T.accent, marginBottom: '40px',
            padding: '5px 14px', border: `1px solid oklch(52% 0.14 35 / 0.3)`,
            borderRadius: '20px',
          }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: T.accent, display: 'inline-block' }} />
          AI Content Agency
        </motion.div>

        <h1 style={{ margin: '0 0 28px', fontFamily: FD, fontWeight: 400, lineHeight: 1.04, letterSpacing: '-2.5px', overflow: 'hidden' }}>
          <div style={{ fontSize: 'clamp(52px, 6vw, 82px)', display: 'block', overflow: 'hidden' }}>
            <Chars text="Your brand," />
          </div>
          <div style={{ fontSize: 'clamp(52px, 6vw, 82px)', display: 'block', color: T.accent, overflow: 'hidden' }}>
            <Chars text="published" />
          </div>
          <div style={{ fontSize: 'clamp(52px, 6vw, 82px)', display: 'block', overflow: 'hidden' }}>
            <Chars text="daily." />
          </div>
        </h1>

        <Reveal delay={0.55}>
          <p style={{ fontSize: 'clamp(16px, 1.7vw, 18px)', lineHeight: '1.75', color: T.muted, marginBottom: '44px', maxWidth: '460px' }}>
            We build a complete content engine for your brand — posts, carousels, reels, and images —
            planned, created, and published automatically. You approve. We handle everything else.
          </p>
        </Reveal>

        <Reveal delay={0.7}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '44px' }}>
            <a href="#pricing" style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '15px 32px', background: T.fg, color: T.bg,
              borderRadius: '10px', textDecoration: 'none', fontSize: '15px', fontWeight: '500',
              transition: 'transform 0.2s, box-shadow 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 28px oklch(14% 0.008 60 / 0.22)' }}
              onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = '' }}>
              See plans <span style={{ fontSize: '16px' }}>→</span>
            </a>
            <a href="#contact" style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '15px 32px', border: `1.5px solid ${T.border}`, color: T.fg,
              borderRadius: '10px', textDecoration: 'none', fontSize: '15px',
              transition: 'border-color 0.2s, background 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = T.fg; e.currentTarget.style.background = 'oklch(14% 0.008 60 / 0.04)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.background = 'transparent' }}>
              Talk to us
            </a>
          </div>
        </Reveal>

        {/* Content type tags */}
        <Reveal delay={0.85}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '48px' }}>
            {CONTENT_TYPES.map(t => (
              <span key={t} style={{
                fontSize: '12px', color: T.muted, padding: '5px 12px',
                border: `1px solid ${T.border}`, borderRadius: '20px',
                background: T.white,
              }}>
                {t}
              </span>
            ))}
          </div>
        </Reveal>

        <Reveal delay={1.0}>
          <div style={{ display: 'flex', gap: '40px', paddingTop: '32px', borderTop: `1px solid ${T.border}` }}>
            {[
              { v: '4', l: 'Platforms' },
              { v: '50+', l: 'Posts / month' },
              { v: '100%', l: 'Human-reviewed' },
            ].map(s => (
              <div key={s.l}>
                <div style={{ fontFamily: FD, fontSize: '30px', color: T.fg, marginBottom: '3px', letterSpacing: '-1px' }}>{s.v}</div>
                <div style={{ fontSize: '12px', color: T.subtle }}>{s.l}</div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>

      {/* Right: phone */}
      <div className={styles.heroRight} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '80px 48px', position: 'relative', minHeight: '100vh',
      }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className={styles.phone}>
          <PhoneScreen phase={2} />
        </motion.div>

        {/* Decorative background shape */}
        <div style={{
          position: 'absolute', inset: 0, zIndex: 0,
          background: 'radial-gradient(ellipse 60% 60% at 50% 50%, oklch(93.5% 0.011 75) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
      </div>
    </section>
  )
}

// ── Platform bar (marquee) ────────────────────────────────────────────────
const PLATFORMS = ['Instagram', 'TikTok', 'LinkedIn', 'Facebook', 'Posts', 'Carousels', 'Reels', 'Stories', 'Auto-published']

function PlatformBar() {
  const items = [...PLATFORMS, ...PLATFORMS]
  return (
    <div style={{
      background: T.dark, padding: '18px 0', overflow: 'hidden',
      borderTop: '1px solid oklch(22% 0.008 60)', borderBottom: '1px solid oklch(22% 0.008 60)',
    }}>
      <div className={styles.marqueeTrack}>
        {items.map((p, i) => (
          <span key={i} style={{
            fontSize: '12px', letterSpacing: '2px', textTransform: 'uppercase',
            color: i % 2 === 0 ? '#6A6663' : T.accent, whiteSpace: 'nowrap',
            flexShrink: 0,
          }}>
            {p}
            <span style={{ color: '#3A3835', marginLeft: '48px' }}>·</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ── Pipeline sequence (sticky scroll) ───────────────────────────────────
const SEQUENCE_PHASES = [
  {
    step: '01',
    title: 'You share your brief',
    body: 'Tell us who you are, what you sell, and who your audience is. Takes 10 minutes. Our system builds your brand profile automatically — voice, tone, visual style, content pillars.',
  },
  {
    step: '02',
    title: 'We build your content plan',
    body: 'Each month we generate a full calendar — topics, formats, platforms, and scheduling — tailored precisely to your brand. You approve the direction before anything is created.',
  },
  {
    step: '03',
    title: 'Content is created and reviewed',
    body: 'Every post is generated by AI and passes through a human review before it reaches you. You approve what you love, request changes on anything else. Nothing is a surprise.',
  },
  {
    step: '04',
    title: 'Published while you sleep',
    body: 'Approved content publishes itself at the optimal time. Instagram, TikTok, LinkedIn, Facebook. Fully automatic. The system tracks performance and gets sharper with every cycle.',
  },
]

function PipelineSequence() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: containerRef, offset: ['start start', 'end end'] })
  const rawPhase = useTransform(scrollYProgress, [0, 0.25, 0.5, 0.75, 1], [0, 0, 1, 2, 3])
  const [phase, setPhase] = useState(0)

  useEffect(() => {
    return rawPhase.on('change', v => setPhase(Math.min(3, Math.max(0, Math.round(v)))))
  }, [rawPhase])

  return (
    <section id="sequence" ref={containerRef} style={{ height: '500vh', position: 'relative', background: T.bgAlt }}>
      <div style={{
        position: 'sticky', top: 0, height: '100vh',
        display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center',
        background: T.bgAlt, overflow: 'hidden',
      }} className={styles.pipelineSticky}>
        {/* Left: step info */}
        <div style={{ padding: 'clamp(40px,6vw,80px)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.subtle, marginBottom: '28px', fontFamily: FB }}>
            The pipeline
          </div>

          {/* Progress bars */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '48px' }}>
            {SEQUENCE_PHASES.map((_, i) => (
              <div key={i}
                style={{
                  height: '2px', flex: 1, borderRadius: '2px',
                  background: i === phase ? T.accent : T.border,
                  transition: 'background 0.3s ease',
                }} />
            ))}
          </div>

          <div style={{ position: 'relative', minHeight: '220px' }}>
            {SEQUENCE_PHASES.map((p, i) => (
              <motion.div key={i}
                initial={false}
                animate={{ opacity: i === phase ? 1 : 0, y: i === phase ? 0 : 20 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: i === phase ? 'auto' : 'none' }}>
                <div style={{ fontFamily: FD, fontSize: 'clamp(56px,6vw,80px)', color: `oklch(88% 0.01 75)`, lineHeight: 1, marginBottom: '20px' }}>
                  {p.step}
                </div>
                <h2 style={{ fontFamily: FD, fontSize: 'clamp(24px,2.8vw,36px)', fontWeight: 400, color: T.fg, marginBottom: '18px', letterSpacing: '-0.8px' }}>
                  {p.title}
                </h2>
                <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.muted, maxWidth: '400px', fontFamily: FB }}>
                  {p.body}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Dots + scroll hint */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '40px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              {SEQUENCE_PHASES.map((_, i) => (
                <div key={i} style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: i === phase ? T.accent : T.border,
                  transform: i === phase ? 'scale(1.3)' : 'scale(1)',
                  transition: 'background 0.3s ease, transform 0.3s ease',
                }} />
              ))}
            </div>
            <span style={{ fontSize: '12px', color: T.subtle, fontFamily: FB }}>Scroll to continue</span>
          </div>
        </div>

        {/* Right: phone */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px' }}>
          <PhoneScreen phase={phase} />
        </div>
      </div>
    </section>
  )
}

// ── Features ──────────────────────────────────────────────────────────────
const FEATURES = [
  { n: '01', title: 'Monthly content calendars', body: 'A full plan of topics, formats, and scheduling built around your brand, upcoming campaigns, and platform goals. You approve the direction before anything is produced.' },
  { n: '02', title: 'AI-generated captions', body: 'Platform-native copy written in your exact brand voice, with platform-specific hashtags and CTAs. Every caption passes through a human review before you see it.' },
  { n: '03', title: 'Branded visuals', body: 'Images generated from your style guide — colours, mood, photography aesthetic. Consistent across every post. Nothing looks like stock.' },
  { n: '04', title: 'Carousels & reels', body: 'Multi-slide educational carousels and short-form video that performs. Growth plan and above. Voiceover included. Structured for retention and reach.' },
  { n: '05', title: 'Auto-publishing', body: 'One approval click. Content posts itself at the optimal time on Instagram, TikTok, LinkedIn, and Facebook. No manual uploads. No missed windows.' },
  { n: '06', title: 'Brand learning loop', body: 'The more content you approve, the sharper the system becomes. Your brand profile refines continuously based on what performs and what you love.' },
]

function FeatureRow({ f, i }: { f: typeof FEATURES[0]; i: number }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  return (
    <motion.div ref={ref} className={styles.featureRow}
      initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay: (i % 3) * 0.06, ease: [0.16, 1, 0.3, 1] }}>
      <div className={styles.featureNum} style={{ fontFamily: FD, fontSize: '18px', color: T.border, paddingTop: '4px' }}>{f.n}</div>
      <div>
        <div style={{ fontSize: 'clamp(16px,1.7vw,20px)', fontWeight: '500', color: T.fg, marginBottom: '8px' }}>{f.title}</div>
        <div style={{ fontSize: '15px', lineHeight: '1.7', color: T.muted, maxWidth: '620px' }}>{f.body}</div>
      </div>
    </motion.div>
  )
}

function Features() {
  return (
    <section style={{ background: T.bg, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <Reveal>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginBottom: '72px', alignItems: 'end' }}
            className={styles.featureHeader}>
            <h2 style={{ fontFamily: FD, fontSize: 'clamp(30px,4vw,50px)', fontWeight: 400, color: T.fg, letterSpacing: '-1.5px', margin: 0 }}>
              Everything your brand needs<br />to stay present.
            </h2>
            <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.muted, margin: 0, maxWidth: '380px' }}>
              Every piece of content is planned, created, reviewed, and published for you.
              One subscription. Everything covered.
            </p>
          </div>
        </Reveal>
        {FEATURES.map((f, i) => <FeatureRow key={f.n} f={f} i={i} />)}
      </div>
    </section>
  )
}

// ── Pricing ───────────────────────────────────────────────────────────────
const PLANS = [
  {
    tier: 'starter',
    name: 'Starter',
    price: 299,
    posts: 10,
    platforms: 1,
    platformList: ['Instagram'],
    formats: ['Posts', 'Stories', 'Carousels'],
    description: 'For businesses taking their first step into consistent, professional social media.',
  },
  {
    tier: 'growth',
    name: 'Growth',
    price: 599,
    posts: 25,
    platforms: 2,
    platformList: ['Instagram', 'TikTok'],
    formats: ['Posts', 'Stories', 'Carousels', 'Reels'],
    description: 'For brands ready to scale across platforms and add video content to their mix.',
    featured: true,
  },
  {
    tier: 'pro',
    name: 'Pro',
    price: 999,
    posts: 50,
    platforms: 4,
    platformList: ['Instagram', 'TikTok', 'LinkedIn', 'Facebook'],
    formats: ['Everything in Growth', 'All 4 platforms'],
    description: 'For businesses that want full coverage across every major social platform.',
  },
]

function Pricing() {
  const [loading, setLoading] = useState<string | null>(null)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  async function startCheckout(tier: string) {
    setLoading(tier)
    setCheckoutError(null)
    try {
      const res = await fetch('/api/stripe/checkout-public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        setCheckoutError(data.error || 'Could not open checkout. Please try again or contact us.')
      }
    } catch {
      setCheckoutError('Connection error. Please try again.')
    } finally {
      setLoading(null)
    }
  }

  return (
    <section id="pricing" style={{ background: T.bgAlt, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <Reveal>
          <div style={{ marginBottom: '64px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.subtle, marginBottom: '16px' }}>Pricing</div>
            <h2 style={{ fontFamily: FD, fontSize: 'clamp(30px,4vw,48px)', fontWeight: 400, color: T.fg, margin: '0 0 16px', letterSpacing: '-1.2px' }}>
              Simple, transparent pricing.
            </h2>
            <p style={{ fontSize: '16px', color: T.muted, margin: 0 }}>
              No setup fees. No long-term contracts. Cancel anytime. Billed monthly in EUR.
            </p>
          </div>
        </Reveal>

        {checkoutError && (
          <div style={{
            marginBottom: '24px', padding: '14px 20px', background: 'oklch(96% 0.01 20)',
            border: '1px solid oklch(88% 0.04 20)', borderRadius: '10px',
            fontSize: '14px', color: 'oklch(45% 0.12 25)',
          }}>
            {checkoutError}{' '}
            <a href="#contact" style={{ color: T.accent, textDecoration: 'underline' }}>Contact us</a> if the problem persists.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '20px', alignItems: 'start' }}
          className={styles.pricingGrid}>
          {PLANS.map((plan, i) => (
            <motion.div key={plan.tier} className={styles.pricingCard}
              initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
              style={{
                background: plan.featured ? 'oklch(14% 0.008 60)' : T.white,
                border: `1px solid ${plan.featured ? T.accent : T.border}`,
                borderRadius: '16px', padding: '32px 28px',
                position: 'relative', marginTop: plan.featured ? '-10px' : 0,
              }}>
              {plan.featured && (
                <div style={{
                  position: 'absolute', top: '-1px', left: '50%', transform: 'translateX(-50%)',
                  background: T.accent, color: '#fff', fontSize: '10px', fontWeight: '600',
                  letterSpacing: '2px', textTransform: 'uppercase', padding: '4px 16px',
                  borderRadius: '0 0 10px 10px',
                }}>Most popular</div>
              )}

              <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: plan.featured ? T.accent : T.subtle, marginBottom: '14px' }}>
                {plan.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginBottom: '10px' }}>
                <span style={{ fontFamily: FD, fontSize: '52px', color: plan.featured ? T.bg : T.fg, lineHeight: 1, fontWeight: 400, letterSpacing: '-2px' }}>€{plan.price}</span>
                <span style={{ fontSize: '14px', color: plan.featured ? '#9A9590' : T.subtle }}>/mo</span>
              </div>
              <p style={{ fontSize: '13px', color: plan.featured ? '#9A9590' : T.muted, marginBottom: '28px', lineHeight: '1.6' }}>{plan.description}</p>

              <div style={{ borderTop: `1px solid ${plan.featured ? '#2E2E2C' : T.bgAlt}`, paddingTop: '24px', marginBottom: '28px' }}>
                <div style={{ fontSize: '13px', fontWeight: '600', color: plan.featured ? T.bg : T.fg, marginBottom: '14px' }}>
                  {plan.posts} posts · {plan.platforms} platform{plan.platforms > 1 ? 's' : ''}
                </div>
                {[...plan.formats, ...plan.platformList].map(f => (
                  <div key={f} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', color: plan.featured ? '#B0ACA6' : T.muted, marginBottom: '10px' }}>
                    <span style={{ color: plan.featured ? T.accent : T.sage, fontSize: '11px', flexShrink: 0 }}>✓</span>
                    {f}
                  </div>
                ))}
              </div>

              <motion.button whileTap={{ scale: 0.97 }}
                onClick={() => startCheckout(plan.tier)}
                disabled={loading !== null}
                style={{
                  width: '100%', padding: '14px', fontSize: '14px', fontWeight: '500',
                  background: plan.featured ? T.accent : T.fg, color: '#fff',
                  border: 'none', borderRadius: '10px',
                  cursor: loading !== null ? 'wait' : 'pointer',
                  opacity: loading !== null && loading !== plan.tier ? 0.55 : 1,
                  transition: 'opacity 0.15s',
                  fontFamily: FB,
                }}>
                {loading === plan.tier ? 'Opening checkout…' : `Start ${plan.name} →`}
              </motion.button>
            </motion.div>
          ))}
        </div>

        <Reveal delay={0.2}>
          <p style={{ textAlign: 'center', fontSize: '14px', color: T.subtle, marginTop: '36px' }}>
            Not sure which plan fits?{' '}
            <a href="#contact" style={{ color: T.accent, textDecoration: 'none' }}>Get in touch →</a>
          </p>
        </Reveal>
      </div>
    </section>
  )
}

// ── The math ──────────────────────────────────────────────────────────────
const MATH_ROWS = [
  { label: 'Traditional agency', value: '€3,000–5,000 / mo', dim: true },
  { label: 'In-house social hire', value: '€2,500–4,000 / mo', dim: true },
  { label: 'Freelance content studio', value: '€1,200–2,500 / mo', dim: true },
  { label: 'Skapa Pro', value: '€999 / mo', dim: false },
]

function MathRow({ row, i }: { row: typeof MATH_ROWS[0]; i: number }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  return (
    <motion.div ref={ref}
      initial={{ opacity: 0, x: 24 }} animate={inView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.45, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
      style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '16px 20px', background: !row.dim ? T.accent : '#1E1E1C',
        borderRadius: '10px', marginBottom: '8px',
      }}>
      <span style={{ fontSize: '14px', color: !row.dim ? '#fff' : '#7A7673' }}>{row.label}</span>
      <span style={{ fontFamily: FD, fontSize: '17px', color: !row.dim ? '#fff' : '#4A4845', fontStyle: row.dim ? 'italic' : 'normal' }}>{row.value}</span>
    </motion.div>
  )
}

function TheMath() {
  return (
    <section style={{ background: T.dark, color: T.bg, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', alignItems: 'center' }}
        className={styles.mathGrid}>
        <div>
          <Reveal>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.accent, marginBottom: '24px' }}>The maths</div>
            <h2 style={{ fontFamily: FD, fontSize: 'clamp(28px,3.5vw,44px)', fontWeight: 400, lineHeight: 1.2, letterSpacing: '-1px', marginBottom: '28px', color: T.bg }}>
              Agency quality.<br />Without the agency price.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p style={{ fontSize: '16px', lineHeight: '1.8', color: '#B0ACA6', marginBottom: '20px' }}>
              A traditional content agency charges €3,000–5,000/month for the same output Skapa delivers at a fraction of the cost.
              The difference is not quality — it is leverage.
            </p>
            <p style={{ fontSize: '16px', lineHeight: '1.8', color: '#B0ACA6' }}>
              Every piece of content passes through a human review before it reaches your brand.
              The AI creates at scale. The manager refines. You approve. That is the model.
            </p>
          </Reveal>
        </div>
        <div>
          {MATH_ROWS.map((row, i) => <MathRow key={row.label} row={row} i={i} />)}
        </div>
      </div>
    </section>
  )
}

// ── Contact ───────────────────────────────────────────────────────────────
function Contact() {
  const [form, setForm] = useState({ name: '', company: '', email: '', message: '', preference: 'email' })
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('sending')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      setStatus(res.ok ? 'done' : 'error')
    } catch {
      setStatus('error')
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '12px 16px', fontSize: '14px', fontFamily: FB,
    background: T.white, border: `1px solid ${T.border}`, borderRadius: '10px',
    color: T.fg, outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.18s, box-shadow 0.18s',
  }

  return (
    <section id="contact" style={{ background: T.bg, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', alignItems: 'start' }}
        className={styles.contactGrid}>

        <div>
          <Reveal>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.subtle, marginBottom: '16px' }}>Get in touch</div>
            <h2 style={{ fontFamily: FD, fontSize: 'clamp(28px,3.5vw,44px)', fontWeight: 400, letterSpacing: '-1px', marginBottom: '24px', color: T.fg }}>
              Let&apos;s start with a conversation.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.muted, marginBottom: '40px' }}>
              Not ready to subscribe yet? Tell us about your brand and what you&apos;re looking for.
              No commitment required.
            </p>
          </Reveal>
          <Reveal delay={0.2}>
            <a href="mailto:hello@skapa.agency" style={{
              display: 'inline-flex', alignItems: 'center', gap: '10px',
              fontSize: '15px', color: T.accent, textDecoration: 'none',
              padding: '12px 0',
            }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.75')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M1 4l7 5 7-5M1 4v8a1 1 0 001 1h12a1 1 0 001-1V4M1 4a1 1 0 011-1h12a1 1 0 011 1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              hello@skapa.agency
            </a>
          </Reveal>
        </div>

        <Reveal delay={0.15}>
          {status === 'done' ? (
            <div style={{ textAlign: 'center', padding: '72px 24px' }}>
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                style={{ fontSize: '48px', marginBottom: '20px' }}>
                ✓
              </motion.div>
              <h3 style={{ fontFamily: FD, fontSize: '24px', fontWeight: 400, color: T.fg, marginBottom: '12px' }}>Message sent.</h3>
              <p style={{ fontSize: '15px', color: T.muted }}>We&apos;ll be in touch shortly.</p>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}
                className={styles.formRow}>
                <div>
                  <label style={{ fontSize: '12px', color: T.subtle, display: 'block', marginBottom: '6px' }}>Your name *</label>
                  <input required value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="Name"
                    style={inputStyle}
                    onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px oklch(52% 0.14 35 / 0.1)` }}
                    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: T.subtle, display: 'block', marginBottom: '6px' }}>Company</label>
                  <input value={form.company}
                    onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
                    placeholder="Your brand"
                    style={inputStyle}
                    onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px oklch(52% 0.14 35 / 0.1)` }}
                    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.subtle, display: 'block', marginBottom: '6px' }}>Email address *</label>
                <input required type="email" value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="you@company.com"
                  style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px oklch(52% 0.14 35 / 0.1)` }}
                  onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.subtle, display: 'block', marginBottom: '6px' }}>What are you looking for? *</label>
                <textarea required value={form.message}
                  onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                  placeholder="Tell us about your brand, your platforms, and what you need…"
                  rows={4} style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }}
                  onFocus={e => { e.target.style.borderColor = T.accent; e.target.style.boxShadow = `0 0 0 3px oklch(52% 0.14 35 / 0.1)` }}
                  onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.subtle, display: 'block', marginBottom: '10px' }}>How would you like to start?</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[
                    { v: 'email', l: 'Email first' },
                    { v: 'call', l: 'Schedule a call' },
                    { v: 'plan', l: 'Jump straight to a plan' },
                  ].map(opt => (
                    <button type="button" key={opt.v}
                      onClick={() => setForm(f => ({ ...f, preference: opt.v }))}
                      style={{
                        padding: '8px 16px', fontSize: '13px', borderRadius: '20px', cursor: 'pointer',
                        border: `1px solid ${form.preference === opt.v ? T.accent : T.border}`,
                        background: form.preference === opt.v ? `oklch(52% 0.14 35 / 0.08)` : 'transparent',
                        color: form.preference === opt.v ? T.accent : T.muted,
                        transition: 'all 0.15s', fontFamily: FB,
                      }}>
                      {opt.l}
                    </button>
                  ))}
                </div>
              </div>
              <motion.button type="submit" whileTap={{ scale: 0.98 }}
                disabled={status === 'sending'}
                style={{
                  padding: '14px', background: T.fg, color: T.bg,
                  border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: '500',
                  cursor: status === 'sending' ? 'wait' : 'pointer',
                  opacity: status === 'sending' ? 0.7 : 1, marginTop: '4px',
                  fontFamily: FB,
                }}>
                {status === 'sending' ? 'Sending…' : status === 'error' ? 'Try again →' : 'Send message →'}
              </motion.button>
              {status === 'error' && (
                <p style={{ fontSize: '13px', color: '#e07461', margin: '0' }}>
                  Something went wrong. Email us directly at{' '}
                  <a href="mailto:hello@skapa.agency" style={{ color: T.accent }}>hello@skapa.agency</a>
                </p>
              )}
              <p style={{ fontSize: '11px', color: T.subtle, margin: 0 }}>
                By submitting, you agree to our{' '}
                <a href="/privacy" style={{ color: T.accent, textDecoration: 'none' }}>Privacy Policy</a>.
              </p>
            </form>
          )}
        </Reveal>
      </div>
    </section>
  )
}

// ── FAQ ───────────────────────────────────────────────────────────────────
const FAQS = [
  { q: 'How quickly can I get started?', a: 'Once you subscribe, you receive an invitation to your portal immediately. You can start filling in your brand brief right away, and your first content calendar is typically ready within 2–3 business days.' },
  { q: 'Can I approve content before it goes live?', a: 'Yes — always. Every piece of content goes through an approval flow. You can approve, request revisions, or discard anything before it reaches your audience. Nothing publishes without your explicit sign-off.' },
  { q: "What if I don't like a piece of content?", a: 'Request a revision in plain language from your portal. "Make the tone warmer", "Try a different angle", "Use a brighter image" — our system regenerates based on your feedback. You can revise as many times as you need.' },
  { q: 'Do you handle all social platforms?', a: 'Instagram, TikTok, LinkedIn, and Facebook. Starter includes Instagram only. Growth adds TikTok. Pro covers all four. All plans include publishing to the platforms in your tier.' },
  { q: 'What happens if I want to cancel?', a: 'Cancel anytime from your billing portal. No contracts, no cancellation fees. Your subscription runs until the end of the current billing period.' },
  { q: 'Is the content unique to my brand?', a: 'Yes. Every piece is generated from your brand profile — voice, visual style, content pillars, audience, and approved examples. The AI learns from your approvals over time and gets progressively better at sounding like you.' },
]

function FAQ() {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <section style={{ background: T.bgAlt, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <Reveal>
          <div style={{ marginBottom: '56px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.subtle, marginBottom: '16px' }}>FAQ</div>
            <h2 style={{ fontFamily: FD, fontSize: 'clamp(28px,3.5vw,44px)', fontWeight: 400, color: T.fg, letterSpacing: '-1px', margin: 0 }}>
              Common questions.
            </h2>
          </div>
        </Reveal>
        {FAQS.map((faq, i) => (
          <div key={i} className={styles.faqItem}>
            <button onClick={() => setOpen(open === i ? null : i)} style={{
              width: '100%', background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '22px 0', gap: '16px', fontFamily: FB,
            }}>
              <span style={{ fontSize: '16px', fontWeight: '500', color: T.fg, textAlign: 'left' }}>{faq.q}</span>
              <motion.span animate={{ rotate: open === i ? 45 : 0 }} transition={{ duration: 0.2 }}
                style={{ fontSize: '22px', color: T.accent, flexShrink: 0, lineHeight: 1, display: 'block' }}>
                +
              </motion.span>
            </button>
            <div className={`${styles.faqAnswer} ${open === i ? styles.faqAnswerOpen : ''}`}>
              <p style={{ fontSize: '15px', lineHeight: '1.75', color: T.muted, margin: 0, paddingBottom: '4px', maxWidth: '620px' }}>{faq.a}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

// ── Footer ────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer style={{ background: T.dark, color: '#9A9590', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: 'clamp(48px,6vw,80px) clamp(24px,5vw,80px)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '40px', marginBottom: '48px' }}
          className={styles.footerGrid}>
          <div>
            <div style={{ fontFamily: FD, fontSize: '24px', color: T.accent, marginBottom: '16px' }}>Skapa</div>
            <p style={{ fontSize: '14px', lineHeight: '1.7', color: '#7A7673', maxWidth: '280px', margin: '0 0 20px' }}>
              AI-powered social media content agency. Your brand, published daily.
            </p>
            <a href="mailto:hello@skapa.agency" style={{ fontSize: '13px', color: T.accent, textDecoration: 'none' }}>
              hello@skapa.agency
            </a>
          </div>
          {[
            { heading: 'Product', links: [{ l: 'How it works', h: '#sequence' }, { l: 'Pricing', h: '#pricing' }, { l: 'FAQ', h: '#' }] },
            { heading: 'Account', links: [{ l: 'Log in', h: '/login' }, { l: 'Get started', h: '#pricing' }, { l: 'Contact', h: '#contact' }] },
            { heading: 'Legal', links: [{ l: 'Privacy Policy', h: '/privacy' }, { l: 'Terms of Service', h: '/terms' }, { l: 'Cookie Policy', h: '/privacy#cookies' }] },
          ].map(col => (
            <div key={col.heading}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: '#5A5755', marginBottom: '16px' }}>{col.heading}</div>
              {col.links.map(link => (
                <a key={link.l} href={link.h}
                  style={{ display: 'block', fontSize: '14px', color: '#7A7673', textDecoration: 'none', marginBottom: '10px', transition: 'color 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.color = T.bg)}
                  onMouseLeave={e => (e.currentTarget.style.color = '#7A7673')}>
                  {link.l}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div style={{ borderTop: '1px solid #2A2A28', paddingTop: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: '#5A5755' }}>© {new Date().getFullYear()} Skapa. All rights reserved.</span>
        </div>
      </div>
    </footer>
  )
}

// ── Main export ───────────────────────────────────────────────────────────
export default function LandingPage({ dashboardUrl }: { dashboardUrl?: string | null }) {
  return (
    <div style={{ overflowX: 'clip' }}>
      <LandingCookieBanner />
      <Nav dashboardUrl={dashboardUrl} />
      <Hero />
      <PlatformBar />
      <PipelineSequence />
      <Features />
      <Pricing />
      <TheMath />
      <Contact />
      <FAQ />
      <Footer />
    </div>
  )
}
