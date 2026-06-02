'use client'

import { useRef, useState, useEffect } from 'react'
import { motion, useInView, useScroll, useTransform } from 'framer-motion'
import styles from '../landing.module.css'
import LandingCookieBanner from './LandingCookieBanner'

// ── Design tokens — Skapa brand board ────────────────────────────────────
const T = {
  bg:     '#F5F2EB',   // warm off-white base
  linen:  '#E1DBC9',   // Linen — alt surfaces
  slate:  '#6B7B84',   // Slate — secondary / muted
  bark:   '#5E4B3B',   // Bark — warm subtext
  fg:     '#3C3C3C',   // Charcoal — primary text
  forest: '#2D4530',   // Forest — brand hero / CTA
  dark:   '#1C2420',   // Deep dark for contrast sections
  border: '#CEC8B5',   // subtle linen border
  white:  '#FFFFFF',
}

const FD = "var(--font-cormorant, 'Cormorant Garamond', Georgia, serif)"
const FB = "var(--font-inter, system-ui, -apple-system, sans-serif)"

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
          {c === ' ' ? ' ' : c}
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

// ── Grain overlay ─────────────────────────────────────────────────────────
function GrainOverlay() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 9998,
        opacity: 0.03,
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        backgroundRepeat: 'repeat',
        backgroundSize: '300px 300px',
      }}
    />
  )
}

// ── Scroll progress line ──────────────────────────────────────────────────
function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  return (
    <motion.div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '2px',
        background: T.forest,
        transformOrigin: '0%',
        scaleX: scrollYProgress,
        zIndex: 200,
      }}
    />
  )
}

// ── Phone mockup ─────────────────────────────────────────────────────────
function PhoneScreen({ phase }: { phase: number }) {
  const phoneW = 260, phoneH = 520
  const screenX = 14, screenY = 48, screenW = 232, screenH = 438

  const phases = [
    // Phase 0: Brief intake
    <g key="p0">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill={T.bg} />
      <text x={screenX + 16} y={screenY + 28} fill={T.forest} fontSize="14" fontWeight="600" fontFamily="Georgia, serif">Skapa</text>
      <text x={screenX + 16} y={screenY + 66} fill={T.slate} fontSize="11">Tell us about your brand</text>
      <rect x={screenX + 10} y={screenY + 76} width={screenW - 20} height={72} rx="10" fill={T.linen} />
      <text x={screenX + 20} y={screenY + 96} fill={T.fg} fontSize="10">We&apos;re a premium wellness brand.</text>
      <text x={screenX + 20} y={screenY + 110} fill={T.fg} fontSize="10">Clean aesthetics, modern lifestyle.</text>
      <text x={screenX + 20} y={screenY + 124} fill={T.forest} fontSize="10">Our audience is 28–45, aspirational...</text>
      <rect x={screenX + 10} y={screenY + 158} width={screenW - 20} height={32} rx="10" fill={T.forest} />
      <text x={screenX + screenW / 2} y={screenY + 179} fill="white" fontSize="11" textAnchor="middle">Analysing your brand...</text>
      <circle cx={screenX + 28} cy={screenY + 216} r={3} fill={T.border} />
      <text x={screenX + 36} y={screenY + 220} fill={T.border} fontSize="9">Brand voice · Content pillars · Audience</text>
      <circle cx={screenX + 28} cy={screenY + 234} r={3} fill={T.border} />
      <text x={screenX + 36} y={screenY + 238} fill={T.border} fontSize="9">Visual style · Tone guidelines</text>
      <circle cx={screenX + 28} cy={screenY + 252} r={3} fill={T.border} />
      <text x={screenX + 36} y={screenY + 256} fill={T.border} fontSize="9">Competitor context · CTAs</text>
    </g>,

    // Phase 1: Calendar generation
    <g key="p1">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill={T.bg} />
      <text x={screenX + 16} y={screenY + 28} fill={T.fg} fontSize="12" fontWeight="600">Creating your content plan</text>
      <text x={screenX + screenW / 2} y={screenY + 80} fill={T.slate} fontSize="10" textAnchor="middle">June 2026 — Content Calendar</text>
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
        <g key={i}>
          <rect x={screenX + 12 + (i % 4) * 56} y={screenY + 90 + Math.floor(i / 4) * 48}
            width={50} height={40} rx="6"
            fill={i < 3 ? T.forest : i < 6 ? T.linen : '#EAE5D7'}
            opacity={i >= 6 ? 0.5 : 1} />
          <text x={screenX + 12 + (i % 4) * 56 + 25} y={screenY + 90 + Math.floor(i / 4) * 48 + 14}
            fill={i < 3 ? '#fff' : T.slate} fontSize="9" textAnchor="middle">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Mon', 'Tue', 'Wed'][i]}
          </text>
          <text x={screenX + 12 + (i % 4) * 56 + 25} y={screenY + 90 + Math.floor(i / 4) * 48 + 26}
            fill={i < 3 ? '#fff' : T.fg} fontSize="8" textAnchor="middle">
            {['Post', 'Story', 'Reel', 'Carousel', 'Post', '...', '...', '...'][i]}
          </text>
        </g>
      ))}
      <rect x={screenX + 10} y={screenY + 300} width={screenW - 20} height={3} rx="2" fill={T.linen} />
      <rect x={screenX + 10} y={screenY + 300} width={(screenW - 20) * 0.68} height={3} rx="2" fill={T.forest} />
      <text x={screenX + 16} y={screenY + 322} fill={T.slate} fontSize="10">Generating captions · images · briefs...</text>
    </g>,

    // Phase 2: Ready for review
    <g key="p2">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill={T.bg} />
      <text x={screenX + 16} y={screenY + 28} fill={T.fg} fontSize="12" fontWeight="600">Ready for review</text>
      <rect x={screenX + screenW - 80} y={screenY + 18} width={72} height={18} rx="9" fill={T.forest} />
      <text x={screenX + screenW - 44} y={screenY + 30} fill="white" fontSize="9" textAnchor="middle">3 items ready</text>
      <rect x={screenX + 10} y={screenY + 54} width={screenW - 20} height={130} rx="10" fill="#6A7A68" />
      <text x={screenX + screenW / 2} y={screenY + 124} fill="rgba(245,242,235,0.8)" fontSize="11" textAnchor="middle" fontStyle="italic">Brand image goes here</text>
      <text x={screenX + 16} y={screenY + 208} fill={T.fg} fontSize="10" fontWeight="600">yourbrand</text>
      <text x={screenX + 16} y={screenY + 224} fill={T.fg} fontSize="10">The future is well-designed. 🖤</text>
      <text x={screenX + 16} y={screenY + 240} fill={T.fg} fontSize="10">Drop this week&apos;s collection before it&apos;s gone.</text>
      <text x={screenX + 16} y={screenY + 258} fill={T.forest} fontSize="10">#style #brand #newarrival</text>
      <line x1={screenX + 10} y1={screenY + 272} x2={screenX + screenW - 10} y2={screenY + 272} stroke={T.border} strokeWidth="0.5" />
      <text x={screenX + 16} y={screenY + 290} fill={T.slate} fontSize="9">✓ Approve   ✎ Revise   ✕ Discard</text>
    </g>,

    // Phase 3: Published
    <g key="p3">
      <rect x={screenX} y={screenY} width={screenW} height={42} fill={T.bg} />
      <text x={screenX + 16} y={screenY + 28} fill={T.forest} fontSize="12" fontWeight="600">✓ Published automatically</text>
      <rect x={screenX + 10} y={screenY + 54} width={screenW - 20} height={130} rx="10" fill="#6A7A68" />
      <text x={screenX + screenW / 2} y={screenY + 124} fill="rgba(245,242,235,0.8)" fontSize="11" textAnchor="middle" fontStyle="italic">Live on Instagram</text>
      <text x={screenX + 16} y={screenY + 208} fill={T.fg} fontSize="10" fontWeight="600">yourbrand</text>
      <text x={screenX + 16} y={screenY + 224} fill={T.fg} fontSize="10">The future is well-designed. 🖤</text>
      <text x={screenX + 16} y={screenY + 256} fill={T.slate} fontSize="10">❤ 412   💬 31   ↗ 3,840 reached</text>
      <rect x={screenX + 10} y={screenY + 276} width={screenW - 20} height={26} rx="8" fill={`${T.forest}22`} />
      <text x={screenX + screenW / 2} y={screenY + 293} fill={T.forest} fontSize="10" textAnchor="middle" fontWeight="500">Auto-published · 09:00 this morning</text>
    </g>,
  ]

  return (
    <svg viewBox={`0 0 ${phoneW} ${phoneH}`} fill="none" xmlns="http://www.w3.org/2000/svg"
      style={{ width: '100%', maxWidth: '280px', filter: 'drop-shadow(0 40px 80px rgba(28,36,32,0.28))' }}>
      <rect x="0" y="0" width={phoneW} height={phoneH} rx="36" fill={T.dark} />
      <rect x={screenX} y={screenY} width={screenW} height={screenH} rx="6" fill={T.bg} />
      <rect x="104" y="14" width="52" height="18" rx="9" fill="rgba(0,0,0,0.4)" />
      <rect x={phoneW - 6} y="120" width="6" height="44" rx="3" fill="rgba(0,0,0,0.3)" />
      <rect x={phoneW - 6} y="178" width="6" height="66" rx="3" fill="rgba(0,0,0,0.3)" />
      <rect x="105" y={phoneH - 16} width="50" height="4" rx="2" fill="rgba(255,255,255,0.15)" />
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

// ── Floating content preview cards ────────────────────────────────────────
function HeroFloatingCards() {
  return (
    <>
      {/* Top-right: Instagram post preview */}
      <motion.div
        initial={{ opacity: 0, y: 20, x: 10 }}
        animate={{ opacity: 1, y: 0, x: 0 }}
        transition={{ delay: 1.0, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className={styles.floatCard}
        style={{
          position: 'absolute',
          top: '14%',
          right: '2%',
          background: T.white,
          borderRadius: '14px',
          padding: '14px 16px',
          boxShadow: '0 8px 32px rgba(44,69,48,0.12), 0 1px 4px rgba(44,69,48,0.07)',
          border: `1px solid ${T.linen}`,
          minWidth: '162px',
          fontFamily: FB,
          zIndex: 2,
        }}>
        <div style={{
          width: '100%', height: '72px', borderRadius: '8px',
          background: `linear-gradient(135deg, #3d5c42 0%, #2D4530 100%)`,
          marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            width: '28px', height: '28px', borderRadius: '50%',
            background: 'rgba(225,219,201,0.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <rect x="1" y="1" width="10" height="10" rx="2.5" stroke="rgba(225,219,201,0.8)" strokeWidth="1.2" />
              <circle cx="6" cy="6" r="2.2" stroke="rgba(225,219,201,0.8)" strokeWidth="1.2" />
            </svg>
          </div>
        </div>
        <div style={{ fontSize: '11px', fontWeight: '600', color: T.fg, marginBottom: '3px' }}>yourbrand</div>
        <div style={{ fontSize: '10px', color: T.slate, lineHeight: 1.4, marginBottom: '7px' }}>The future is well-designed. Drop this week&apos;s collection.</div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '10px', color: T.slate }}>♥ 412</span>
          <span style={{ fontSize: '10px', color: T.slate }}>💬 31</span>
          <span style={{ fontSize: '10px', color: T.forest, fontWeight: '500', marginLeft: 'auto' }}>↗ 3.8k</span>
        </div>
      </motion.div>

      {/* Bottom-left: Auto-publish status */}
      <motion.div
        initial={{ opacity: 0, y: -20, x: -10 }}
        animate={{ opacity: 1, y: 0, x: 0 }}
        transition={{ delay: 1.25, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className={styles.floatCardAlt}
        style={{
          position: 'absolute',
          bottom: '18%',
          left: '2%',
          background: T.white,
          borderRadius: '14px',
          padding: '12px 15px',
          boxShadow: '0 8px 32px rgba(44,69,48,0.12), 0 1px 4px rgba(44,69,48,0.07)',
          border: `1px solid ${T.linen}`,
          fontFamily: FB,
          zIndex: 2,
          minWidth: '148px',
        }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '6px' }}>
          <div style={{ width: '7px', height: '7px', borderRadius: '50%', background: T.forest, flexShrink: 0 }} />
          <span style={{ fontSize: '11px', fontWeight: '600', color: T.forest }}>Auto-published</span>
        </div>
        <div style={{ fontSize: '10px', color: T.slate, marginBottom: '8px', lineHeight: 1.4 }}>09:00 this morning<br />Instagram · LinkedIn</div>
        <div style={{
          display: 'flex', gap: '4px',
        }}>
          {['IG', 'LI', 'TK'].map(pl => (
            <span key={pl} style={{
              fontSize: '9px', fontWeight: '600',
              color: T.forest, background: `${T.forest}12`,
              padding: '2px 7px', borderRadius: '4px',
            }}>{pl}</span>
          ))}
        </div>
      </motion.div>
    </>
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
      <a href="/" style={{ fontFamily: FD, fontSize: '22px', fontWeight: 300, color: T.forest, textDecoration: 'none', letterSpacing: '0.2px' }}>
        Skapa
      </a>

      {/* Desktop */}
      <div className={styles.desktopNav} style={{ display: 'flex', gap: '32px', alignItems: 'center' }}>
        {navLinks.map(({ label, href }) => (
          <a key={label} href={href}
            style={{ fontSize: '14px', color: T.slate, textDecoration: 'none', transition: 'color 0.15s' }}
            onMouseEnter={e => (e.currentTarget.style.color = T.fg)}
            onMouseLeave={e => (e.currentTarget.style.color = T.slate)}>
            {label}
          </a>
        ))}

        {dashboardUrl ? (
          <a href={dashboardUrl} style={{
            fontSize: '14px', fontWeight: '500', color: T.white, textDecoration: 'none',
            padding: '8px 20px', background: T.forest, borderRadius: '8px',
            transition: 'opacity 0.18s',
          }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
            Open dashboard →
          </a>
        ) : (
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
              padding: '8px 20px', background: T.forest, borderRadius: '8px',
              transition: 'opacity 0.18s',
            }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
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
                padding: '12px', background: T.forest, borderRadius: '8px', textDecoration: 'none',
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
                  padding: '12px', background: T.forest, borderRadius: '8px', textDecoration: 'none',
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
            color: T.forest, marginBottom: '40px',
            padding: '5px 14px', border: `1px solid ${T.forest}44`,
            borderRadius: '20px',
          }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: T.forest, display: 'inline-block' }} />
          AI Content Agency
        </motion.div>

        <h1 style={{ margin: '0 0 28px', fontFamily: FD, fontWeight: 300, lineHeight: 1.04, letterSpacing: '-2.5px', overflow: 'hidden' }}>
          <div style={{ fontSize: 'clamp(52px, 6vw, 84px)', display: 'block', overflow: 'hidden' }}>
            <Chars text="Your brand," />
          </div>
          <div style={{ fontSize: 'clamp(52px, 6vw, 84px)', display: 'block', color: T.forest, overflow: 'hidden' }}>
            <Chars text="published" />
          </div>
          <div style={{ fontSize: 'clamp(52px, 6vw, 84px)', display: 'block', overflow: 'hidden' }}>
            <Chars text="daily." />
          </div>
        </h1>

        <Reveal delay={0.55}>
          <p style={{ fontSize: 'clamp(15px, 1.6vw, 17px)', lineHeight: '1.8', color: T.slate, marginBottom: '44px', maxWidth: '460px' }}>
            We build a complete content engine for your brand — posts, carousels, reels, and images —
            planned, created, and published automatically. You approve. We handle everything else.
          </p>
        </Reveal>

        <Reveal delay={0.7}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '44px' }}>
            <a href="#pricing" style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '14px 30px', background: T.forest, color: T.white,
              borderRadius: '10px', textDecoration: 'none', fontSize: '15px', fontWeight: '500',
              transition: 'transform 0.2s, box-shadow 0.2s, opacity 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 28px rgba(45,69,48,0.28)'; e.currentTarget.style.opacity = '0.9' }}
              onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; e.currentTarget.style.opacity = '1' }}>
              See plans <span style={{ fontSize: '16px' }}>→</span>
            </a>
            <a href="#contact" style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '14px 30px', border: `1.5px solid ${T.border}`, color: T.fg,
              borderRadius: '10px', textDecoration: 'none', fontSize: '15px',
              transition: 'border-color 0.2s, background 0.2s',
            }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = T.fg; e.currentTarget.style.background = `${T.fg}07` }}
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
                fontSize: '12px', color: T.slate, padding: '5px 12px',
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
              { v: '40+', l: 'Posts / month' },
              { v: '100%', l: 'Human-reviewed' },
            ].map(s => (
              <div key={s.l}>
                <div style={{ fontFamily: FD, fontSize: '32px', fontWeight: 300, color: T.fg, marginBottom: '3px', letterSpacing: '-1px' }}>{s.v}</div>
                <div style={{ fontSize: '12px', color: T.slate }}>{s.l}</div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>

      {/* Right: phone + floating cards */}
      <div className={styles.heroRight} style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '80px 48px', position: 'relative', minHeight: '100vh',
      }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className={styles.phone}
          style={{ position: 'relative', zIndex: 1 }}>
          <PhoneScreen phase={2} />
        </motion.div>

        <HeroFloatingCards />

        {/* Decorative linen circle */}
        <div style={{
          position: 'absolute', width: '380px', height: '380px',
          borderRadius: '50%', background: T.linen,
          top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          zIndex: 0, opacity: 0.5,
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
      borderTop: `1px solid ${T.forest}55`, borderBottom: `1px solid ${T.forest}55`,
    }}>
      <div className={styles.marqueeTrack}>
        {items.map((p, i) => (
          <span key={i} style={{
            fontSize: '11px', letterSpacing: '2.5px', textTransform: 'uppercase',
            color: i % 2 === 0 ? 'rgba(225,219,201,0.45)' : T.linen, whiteSpace: 'nowrap',
            flexShrink: 0, fontFamily: FB,
          }}>
            {p}
            <span style={{ color: `${T.forest}70`, marginLeft: '48px' }}>·</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ── Stats row ────────────────────────────────────────────────────────────
const STATS = [
  { value: '40+', unit: 'posts / month', desc: 'Planned, created, and\npublished per client' },
  { value: '×4', unit: 'platforms covered', desc: 'Instagram · TikTok\nLinkedIn · Facebook' },
  { value: '100%', unit: 'human-reviewed', desc: 'Every piece of content\nbefore it reaches you' },
]

function StatCell({ s, i }: { s: typeof STATS[0]; i: number }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 24 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] as [number,number,number,number] }}
      style={{
        padding: 'clamp(36px,4vw,56px) clamp(24px,3vw,40px)',
        borderRight: `1px solid ${T.border}`,
        borderBottom: `1px solid ${T.border}`,
      }}>
      <div style={{ fontFamily: FD, fontSize: 'clamp(48px,5vw,72px)', fontWeight: 300, color: T.forest, lineHeight: 1, letterSpacing: '-2px', marginBottom: '8px' }}>
        {s.value}
      </div>
      <div style={{ fontSize: '13px', fontWeight: '500', color: T.fg, marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
        {s.unit}
      </div>
      <div style={{ fontSize: '13px', color: T.slate, lineHeight: 1.6, whiteSpace: 'pre-line' }}>
        {s.desc}
      </div>
    </motion.div>
  )
}

function StatsRow() {
  return (
    <section style={{
      background: T.bg, borderBottom: `1px solid ${T.border}`,
      fontFamily: FB,
    }}>
      <div style={{
        maxWidth: '1100px', margin: '0 auto',
        display: 'grid', gridTemplateColumns: 'repeat(3,1fr)',
        borderLeft: `1px solid ${T.border}`,
      }} className={styles.statsGrid}>
        {STATS.map((s, i) => <StatCell key={s.value} s={s} i={i} />)}
      </div>
    </section>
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
    <section id="sequence" ref={containerRef} style={{ height: '500vh', position: 'relative', background: T.linen }}>
      <div style={{
        position: 'sticky', top: 0, height: '100vh',
        display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center',
        background: T.linen, overflow: 'hidden',
      }} className={styles.pipelineSticky}>
        {/* Left: step info */}
        <div style={{ padding: 'clamp(40px,6vw,80px)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.slate, marginBottom: '28px', fontFamily: FB }}>
            The pipeline
          </div>

          {/* Progress bars */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '48px' }}>
            {SEQUENCE_PHASES.map((_, i) => (
              <div key={i}
                style={{
                  height: '2px', flex: 1, borderRadius: '2px',
                  background: i === phase ? T.forest : T.border,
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
                <div style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(56px,6vw,80px)', color: `${T.border}`, lineHeight: 1, marginBottom: '20px' }}>
                  {p.step}
                </div>
                <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(24px,2.8vw,38px)', color: T.fg, marginBottom: '18px', letterSpacing: '-0.8px' }}>
                  {p.title}
                </h2>
                <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.bark, maxWidth: '400px', fontFamily: FB }}>
                  {p.body}
                </p>
              </motion.div>
            ))}
          </div>

          {/* Dots */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '40px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              {SEQUENCE_PHASES.map((_, i) => (
                <div key={i} style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: i === phase ? T.forest : T.border,
                  transform: i === phase ? 'scale(1.3)' : 'scale(1)',
                  transition: 'background 0.3s ease, transform 0.3s ease',
                }} />
              ))}
            </div>
            <span style={{ fontSize: '12px', color: T.slate, fontFamily: FB }}>Scroll to continue</span>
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
  const [hovered, setHovered] = useState(false)
  return (
    <motion.div ref={ref} className={styles.featureRow}
      initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay: (i % 3) * 0.06, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}>
      <div className={styles.featureNum} style={{ fontFamily: FD, fontWeight: 300, fontSize: '20px', color: hovered ? T.forest : T.border, paddingTop: '4px', transition: 'color 0.2s' }}>{f.n}</div>
      <div>
        <div style={{ fontSize: 'clamp(16px,1.7vw,20px)', fontWeight: '500', color: T.fg, marginBottom: '8px' }}>{f.title}</div>
        <div style={{ fontSize: '15px', lineHeight: '1.7', color: T.slate, maxWidth: '620px' }}>{f.body}</div>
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
            <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(30px,4vw,52px)', color: T.fg, letterSpacing: '-1.5px', margin: 0 }}>
              Everything your brand needs<br />to stay present.
            </h2>
            <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.slate, margin: 0, maxWidth: '380px' }}>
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
    posts: 8,
    platforms: 1,
    platformList: ['Instagram'],
    formats: ['Posts', 'Stories', 'Carousels'],
    description: 'Establish a consistent, professional brand on Instagram.',
  },
  {
    tier: 'growth',
    name: 'Growth',
    price: 599,
    posts: 20,
    platforms: 2,
    platformList: ['Instagram', 'TikTok'],
    formats: ['Posts', 'Stories', 'Carousels', 'Video reels'],
    description: 'Expand your reach with content, reels, and story campaigns across two platforms.',
    featured: true,
  },
  {
    tier: 'pro',
    name: 'Pro',
    price: 999,
    posts: 40,
    platforms: 4,
    platformList: ['Instagram', 'TikTok', 'LinkedIn', 'Facebook'],
    formats: ['Everything in Growth', 'All 4 platforms'],
    description: 'Complete end-to-end management across every major social platform.',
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
    <section id="pricing" style={{ background: T.linen, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <Reveal>
          <div style={{ marginBottom: '64px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.slate, marginBottom: '16px' }}>Pricing</div>
            <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(30px,4vw,50px)', color: T.fg, margin: '0 0 16px', letterSpacing: '-1.2px' }}>
              Simple, transparent pricing.
            </h2>
            <p style={{ fontSize: '16px', color: T.slate, margin: 0 }}>
              No setup fees. No long-term contracts. Cancel anytime. Billed monthly in EUR.
            </p>
          </div>
        </Reveal>

        {checkoutError && (
          <div style={{
            marginBottom: '24px', padding: '14px 20px', background: '#fdf2f2',
            border: '1px solid #f5c5c5', borderRadius: '10px',
            fontSize: '14px', color: '#8b3a3a',
          }}>
            {checkoutError}{' '}
            <a href="#contact" style={{ color: T.forest, textDecoration: 'underline' }}>Contact us</a> if the problem persists.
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
                background: plan.featured ? T.forest : T.white,
                border: `1px solid ${plan.featured ? T.forest : T.border}`,
                borderRadius: '16px', padding: '32px 28px',
                position: 'relative', marginTop: plan.featured ? '-10px' : 0,
              }}>
              {plan.featured && (
                <div style={{
                  position: 'absolute', top: '-1px', left: '50%', transform: 'translateX(-50%)',
                  background: T.bark, color: T.linen, fontSize: '10px', fontWeight: '600',
                  letterSpacing: '2px', textTransform: 'uppercase', padding: '4px 16px',
                  borderRadius: '0 0 10px 10px',
                }}>Most popular</div>
              )}

              <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: plan.featured ? T.linen : T.slate, marginBottom: '14px', opacity: plan.featured ? 0.8 : 1 }}>
                {plan.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginBottom: '10px' }}>
                <span style={{ fontFamily: FD, fontWeight: 300, fontSize: '52px', color: plan.featured ? T.white : T.fg, lineHeight: 1, letterSpacing: '-2px' }}>€{plan.price}</span>
                <span style={{ fontSize: '14px', color: plan.featured ? 'rgba(225,219,201,0.6)' : T.slate }}>/mo</span>
              </div>
              <p style={{ fontSize: '13px', color: plan.featured ? 'rgba(225,219,201,0.8)' : T.slate, marginBottom: '28px', lineHeight: '1.6' }}>{plan.description}</p>

              <div style={{ borderTop: `1px solid ${plan.featured ? 'rgba(225,219,201,0.18)' : T.linen}`, paddingTop: '24px', marginBottom: '28px' }}>
                <div style={{ fontSize: '13px', fontWeight: '600', color: plan.featured ? T.linen : T.fg, marginBottom: '14px' }}>
                  {plan.posts} posts · {plan.platforms} platform{plan.platforms > 1 ? 's' : ''}
                </div>
                {[...plan.formats, ...plan.platformList].map(f => (
                  <div key={f} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', color: plan.featured ? 'rgba(225,219,201,0.8)' : T.slate, marginBottom: '10px' }}>
                    <span style={{ color: plan.featured ? T.linen : T.forest, fontSize: '11px', flexShrink: 0 }}>✓</span>
                    {f}
                  </div>
                ))}
              </div>

              <motion.button whileTap={{ scale: 0.97 }}
                onClick={() => startCheckout(plan.tier)}
                disabled={loading !== null}
                style={{
                  width: '100%', padding: '14px', fontSize: '14px', fontWeight: '500',
                  background: plan.featured ? T.linen : T.forest,
                  color: plan.featured ? T.forest : T.white,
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
          <p style={{ textAlign: 'center', fontSize: '14px', color: T.slate, marginTop: '36px' }}>
            Not sure which plan fits?{' '}
            <a href="#contact" style={{ color: T.forest, textDecoration: 'none' }}>Get in touch →</a>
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
        padding: '16px 20px', background: !row.dim ? T.forest : 'rgba(255,255,255,0.04)',
        borderRadius: '10px', marginBottom: '8px',
        border: `1px solid ${!row.dim ? T.forest : 'rgba(255,255,255,0.07)'}`,
      }}>
      <span style={{ fontSize: '14px', color: !row.dim ? T.linen : 'rgba(225,219,201,0.35)' }}>{row.label}</span>
      <span style={{ fontFamily: FD, fontWeight: 300, fontSize: '18px', color: !row.dim ? T.white : 'rgba(225,219,201,0.2)', fontStyle: row.dim ? 'italic' : 'normal' }}>{row.value}</span>
    </motion.div>
  )
}

function TheMath() {
  return (
    <section style={{ background: T.dark, color: T.linen, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', alignItems: 'center' }}
        className={styles.mathGrid}>
        <div>
          <Reveal>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.forest, marginBottom: '24px' }}>The maths</div>
            <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(28px,3.5vw,46px)', lineHeight: 1.2, letterSpacing: '-1px', marginBottom: '28px', color: T.linen }}>
              Agency quality.<br />Without the agency price.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p style={{ fontSize: '16px', lineHeight: '1.8', color: 'rgba(225,219,201,0.65)', marginBottom: '20px' }}>
              A traditional content agency charges €3,000–5,000/month for the same output Skapa delivers at a fraction of the cost.
              The difference is not quality — it is leverage.
            </p>
            <p style={{ fontSize: '16px', lineHeight: '1.8', color: 'rgba(225,219,201,0.65)' }}>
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
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.slate, marginBottom: '16px' }}>Get in touch</div>
            <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(28px,3.5vw,46px)', letterSpacing: '-1px', marginBottom: '24px', color: T.fg }}>
              Let&apos;s start with a conversation.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p style={{ fontSize: '16px', lineHeight: '1.75', color: T.slate, marginBottom: '40px' }}>
              Not ready to subscribe yet? Tell us about your brand and what you&apos;re looking for.
              No commitment required.
            </p>
          </Reveal>
          <Reveal delay={0.2}>
            <a href="mailto:hello@skapa.agency" style={{
              display: 'inline-flex', alignItems: 'center', gap: '10px',
              fontSize: '15px', color: T.forest, textDecoration: 'none',
              padding: '12px 0',
            }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.7')}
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
                style={{ fontSize: '48px', marginBottom: '20px', color: T.forest }}>
                ✓
              </motion.div>
              <h3 style={{ fontFamily: FD, fontWeight: 300, fontSize: '26px', color: T.fg, marginBottom: '12px' }}>Message sent.</h3>
              <p style={{ fontSize: '15px', color: T.slate }}>We&apos;ll be in touch shortly.</p>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}
                className={styles.formRow}>
                <div>
                  <label style={{ fontSize: '12px', color: T.slate, display: 'block', marginBottom: '6px' }}>Your name *</label>
                  <input required value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="Name"
                    style={inputStyle}
                    onFocus={e => { e.target.style.borderColor = T.forest; e.target.style.boxShadow = `0 0 0 3px ${T.forest}18` }}
                    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', color: T.slate, display: 'block', marginBottom: '6px' }}>Company</label>
                  <input value={form.company}
                    onChange={e => setForm(f => ({ ...f, company: e.target.value }))}
                    placeholder="Your brand"
                    style={inputStyle}
                    onFocus={e => { e.target.style.borderColor = T.forest; e.target.style.boxShadow = `0 0 0 3px ${T.forest}18` }}
                    onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.slate, display: 'block', marginBottom: '6px' }}>Email address *</label>
                <input required type="email" value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="you@company.com"
                  style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = T.forest; e.target.style.boxShadow = `0 0 0 3px ${T.forest}18` }}
                  onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.slate, display: 'block', marginBottom: '6px' }}>What are you looking for? *</label>
                <textarea required value={form.message}
                  onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                  placeholder="Tell us about your brand, your platforms, and what you need…"
                  rows={4} style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }}
                  onFocus={e => { e.target.style.borderColor = T.forest; e.target.style.boxShadow = `0 0 0 3px ${T.forest}18` }}
                  onBlur={e => { e.target.style.borderColor = T.border; e.target.style.boxShadow = '' }} />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: T.slate, display: 'block', marginBottom: '10px' }}>How would you like to start?</label>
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
                        border: `1px solid ${form.preference === opt.v ? T.forest : T.border}`,
                        background: form.preference === opt.v ? `${T.forest}0e` : 'transparent',
                        color: form.preference === opt.v ? T.forest : T.slate,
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
                  padding: '14px', background: T.forest, color: T.linen,
                  border: 'none', borderRadius: '10px', fontSize: '14px', fontWeight: '500',
                  cursor: status === 'sending' ? 'wait' : 'pointer',
                  opacity: status === 'sending' ? 0.7 : 1, marginTop: '4px',
                  fontFamily: FB, transition: 'opacity 0.18s',
                }}>
                {status === 'sending' ? 'Sending…' : status === 'error' ? 'Try again →' : 'Send message →'}
              </motion.button>
              {status === 'error' && (
                <p style={{ fontSize: '13px', color: '#c0392b', margin: '0' }}>
                  Something went wrong. Email us directly at{' '}
                  <a href="mailto:hello@skapa.agency" style={{ color: T.forest }}>hello@skapa.agency</a>
                </p>
              )}
              <p style={{ fontSize: '11px', color: T.slate, margin: 0 }}>
                By submitting, you agree to our{' '}
                <a href="/privacy" style={{ color: T.forest, textDecoration: 'none' }}>Privacy Policy</a>.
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
    <section style={{ background: T.linen, padding: 'clamp(80px,8vw,128px) clamp(24px,5vw,80px)', fontFamily: FB }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <Reveal>
          <div style={{ marginBottom: '56px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase', color: T.slate, marginBottom: '16px' }}>FAQ</div>
            <h2 style={{ fontFamily: FD, fontWeight: 300, fontSize: 'clamp(28px,3.5vw,46px)', color: T.fg, letterSpacing: '-1px', margin: 0 }}>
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
                style={{ fontSize: '22px', color: T.forest, flexShrink: 0, lineHeight: 1, display: 'block' }}>
                +
              </motion.span>
            </button>
            <div className={`${styles.faqAnswer} ${open === i ? styles.faqAnswerOpen : ''}`}>
              <p style={{ fontSize: '15px', lineHeight: '1.75', color: T.bark, margin: 0, paddingBottom: '4px', maxWidth: '620px' }}>{faq.a}</p>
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
    <footer style={{ background: T.dark, color: 'rgba(225,219,201,0.5)', fontFamily: FB }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: 'clamp(48px,6vw,80px) clamp(24px,5vw,80px)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '40px', marginBottom: '48px' }}
          className={styles.footerGrid}>
          <div>
            <div style={{ fontFamily: FD, fontWeight: 300, fontSize: '26px', color: T.forest, marginBottom: '16px', letterSpacing: '0.3px' }}>Skapa</div>
            <p style={{ fontSize: '14px', lineHeight: '1.7', color: 'rgba(225,219,201,0.45)', maxWidth: '280px', margin: '0 0 8px' }}>
              Built to create.
            </p>
            <p style={{ fontSize: '13px', lineHeight: '1.7', color: 'rgba(225,219,201,0.35)', maxWidth: '280px', margin: '0 0 20px' }}>
              AI-powered social media content agency. Your brand, published daily.
            </p>
            <a href="mailto:hello@skapa.agency" style={{ fontSize: '13px', color: T.forest, textDecoration: 'none', opacity: 0.9 }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '0.9')}>
              hello@skapa.agency
            </a>
          </div>
          {[
            { heading: 'Product', links: [{ l: 'How it works', h: '#sequence' }, { l: 'Pricing', h: '#pricing' }, { l: 'FAQ', h: '#' }] },
            { heading: 'Account', links: [{ l: 'Log in', h: '/login' }, { l: 'Get started', h: '#pricing' }, { l: 'Contact', h: '#contact' }] },
            { heading: 'Legal', links: [{ l: 'Privacy Policy', h: '/privacy' }, { l: 'Terms of Service', h: '/terms' }, { l: 'Cookie Policy', h: '/privacy#cookies' }] },
          ].map(col => (
            <div key={col.heading}>
              <div style={{ fontSize: '11px', letterSpacing: '2px', textTransform: 'uppercase', color: 'rgba(225,219,201,0.25)', marginBottom: '16px' }}>{col.heading}</div>
              {col.links.map(link => (
                <a key={link.l} href={link.h}
                  style={{ display: 'block', fontSize: '14px', color: 'rgba(225,219,201,0.45)', textDecoration: 'none', marginBottom: '10px', transition: 'color 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.color = T.linen)}
                  onMouseLeave={e => (e.currentTarget.style.color = 'rgba(225,219,201,0.45)')}>
                  {link.l}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div style={{ borderTop: '1px solid rgba(225,219,201,0.1)', paddingTop: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: 'rgba(225,219,201,0.25)' }}>© {new Date().getFullYear()} Skapa. All rights reserved.</span>
          <span style={{ fontSize: '12px', color: 'rgba(225,219,201,0.2)', fontFamily: FD, fontWeight: 300, fontStyle: 'italic' }}>Built to create.</span>
        </div>
      </div>
    </footer>
  )
}

// ── Main export ───────────────────────────────────────────────────────────
export default function LandingPage({ dashboardUrl }: { dashboardUrl?: string | null }) {
  return (
    <div style={{ overflowX: 'clip' }}>
      <GrainOverlay />
      <ScrollProgress />
      <LandingCookieBanner />
      <Nav dashboardUrl={dashboardUrl} />
      <Hero />
      <PlatformBar />
      <StatsRow />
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
