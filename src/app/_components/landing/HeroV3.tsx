'use client'

/*
 * HeroV3 — typography-led hero on a live WebGL aurora.
 * Replaces the device-mockup hero: the H1 carries the differentiator, and the
 * right side is a 3D pointer-tilt "queue card" showing the SYSTEM working
 * (drafted → generated → queued states), not invented vanity metrics.
 */

import { useRef } from 'react'
import {
  motion, useScroll, useTransform, useSpring, useMotionValue,
  useMotionTemplate, useReducedMotion,
} from 'framer-motion'
import AuroraBackdrop from './AuroraBackdrop'
import Magnetic from '../brand/Magnetic'

const REVEAL = [0.22, 1, 0.36, 1] as const
const EASE = [0.16, 1, 0.3, 1] as const

function MaskLine({ children, delay = 0, reduced }: { children: React.ReactNode; delay?: number; reduced: boolean }) {
  return (
    <span style={{ display: 'block', overflow: 'hidden', paddingBottom: '0.06em' }}>
      <motion.span
        style={{ display: 'block', transformOrigin: 'left bottom' }}
        initial={reduced ? false : { y: '110%', rotate: 4 }}
        animate={{ y: '0%', rotate: 0 }}
        transition={{ duration: 1.0, ease: REVEAL, delay }}
      >
        {children}
      </motion.span>
    </span>
  )
}

/* ── Live queue card ─────────────────────────────────────────────────────── */
function QueueCard({ reduced }: { reduced: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const rectRef = useRef<DOMRect | null>(null)
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 180, damping: 18, mass: 0.5 })
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), { stiffness: 180, damping: 18, mass: 0.5 })
  const gx = useTransform(mx, [-0.5, 0.5], [25, 75])
  const gy = useTransform(my, [-0.5, 0.5], [20, 80])
  const glare = useMotionTemplate`radial-gradient(circle at ${gx}% ${gy}%, rgba(157,174,159,0.14), transparent 60%)`

  function onEnter() {
    rectRef.current = wrapRef.current?.getBoundingClientRect() ?? null
  }
  function onMove(e: React.PointerEvent) {
    if (e.pointerType !== 'mouse' || reduced) return
    const r = rectRef.current
    if (!r) return
    mx.set((e.clientX - r.left) / r.width - 0.5)
    my.set((e.clientY - r.top) / r.height - 0.5)
  }
  function onLeave() { mx.set(0); my.set(0) }

  const chip = (label: string, live = false): React.ReactNode => (
    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {live ? (
        <motion.span
          animate={reduced ? undefined : { opacity: [1, 0.35, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
          style={{ width: 6, height: 6, borderRadius: '50%', background: '#5fcc73', flexShrink: 0 }}
        />
      ) : (
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--skapa-sage)', flexShrink: 0 }} />
      )}
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.55)' }}>{label}</span>
    </div>
  )

  return (
    <div ref={wrapRef} style={{ perspective: 1000 }} onPointerEnter={onEnter} onPointerMove={onMove} onPointerLeave={onLeave}>
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 1.1, ease: EASE, delay: 0.45 }}
        style={{
          rotateX: reduced ? 0 : rotateX,
          rotateY: reduced ? 0 : rotateY,
          transformStyle: 'preserve-3d',
          width: 'min(100%, 400px)', aspectRatio: '4/5', borderRadius: 24,
          background: 'linear-gradient(160deg, #232E27, #1A231E)',
          border: '1px solid rgba(157,174,159,0.16)',
          overflow: 'hidden', position: 'relative',
          display: 'flex', flexDirection: 'column', gap: 14,
          padding: 'clamp(18px,2vw,26px)',
          boxShadow: '0 60px 110px -40px rgba(0,0,0,0.7)',
        }}
      >
        {/* glare */}
        <motion.div aria-hidden style={{ position: 'absolute', inset: 0, background: glare, pointerEvents: 'none' }} />

        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, transform: 'translateZ(40px)' }}>
          <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 10, color: 'var(--skapa-bg)', lineHeight: 1 }}>S</span>
          </span>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-sage)', flex: 1 }}>Skapa · content queue</span>
          <motion.span
            animate={reduced ? undefined : { opacity: [1, 0.3, 1] }}
            transition={{ duration: 2.6, repeat: Infinity }}
            style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--skapa-sage)' }}
          />
        </div>

        {/* mini post preview — ARCA editorial mock, CSS-composed */}
        <div style={{ borderRadius: 14, overflow: 'hidden', position: 'relative', aspectRatio: '5/3.4', background: 'var(--skapa-bg)', transform: 'translateZ(55px)', flexShrink: 0 }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '42%', background: 'var(--skapa-dark)' }} />
          <div style={{
            position: 'absolute', top: '26%', left: '50%', transform: 'translateX(-50%)',
            width: '62%', aspectRatio: '3/1.7', background: 'var(--skapa-forest)', borderRadius: 8,
            boxShadow: '0 10px 26px rgba(28,36,32,0.35)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 20, color: 'rgba(245,242,235,0.95)', letterSpacing: '-0.04em', lineHeight: 1 }}>ARCA</span>
            <span style={{ width: 24, height: 1, background: 'rgba(157,174,159,0.45)', margin: '5px 0 4px' }} />
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 5.5, color: 'rgba(157,174,159,0.72)', letterSpacing: '0.18em', textTransform: 'uppercase' }}>Spring Collection</span>
          </div>
          <div style={{ position: 'absolute', bottom: 7, left: 12, fontFamily: 'var(--font-body)', fontSize: 7, color: 'var(--skapa-bark)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>New arrivals</div>
        </div>

        {/* caption */}
        <div style={{ transform: 'translateZ(35px)' }}>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, lineHeight: 1.55, color: 'rgba(245,242,235,0.75)' }}>
            Slow mornings, considered work. The new collection has arrived.
          </div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'var(--skapa-sage)', marginTop: 3 }}>#craft #slowliving</div>
        </div>

        {/* system states — honest pipeline proof */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, transform: 'translateZ(30px)' }}>
          {chip('Caption drafted · just now')}
          {chip('Image generated · 0.8s')}
          {chip('Queued · Tue 09:00', true)}
        </div>

        {/* approve pill — decorative */}
        <div aria-hidden style={{
          marginTop: 'auto', transform: 'translateZ(45px)',
          background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', textAlign: 'center',
          borderRadius: 100, padding: '12px', fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600,
        }}>
          Approve ✓
        </div>
      </motion.div>
    </div>
  )
}

/* ── Hero ────────────────────────────────────────────────────────────────── */
export default function HeroV3() {
  const sectionRef = useRef<HTMLElement>(null)
  const reduced = useReducedMotion() ?? false
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end start'] })
  const copyY = useTransform(scrollYProgress, [0, 1], [0, 30])
  const cardY = useTransform(scrollYProgress, [0, 1], [0, -50])
  const fade = useTransform(scrollYProgress, [0, 0.85], [1, 0])

  return (
    <section ref={sectionRef} style={{ position: 'relative', minHeight: '100svh', background: 'var(--skapa-dark)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <AuroraBackdrop style={{ zIndex: 1 }} />
      {/* scrim composes the seam into the dark ticker band below */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', background: 'linear-gradient(to bottom, rgba(28,36,32,0) 0%, rgba(28,36,32,0.35) 78%, rgba(28,36,32,0.72) 100%)' }} />
      {/* single ghost watermark — the one kept atmosphere layer */}
      <div aria-hidden style={{ position: 'absolute', bottom: '-6%', right: '-3%', zIndex: 2, fontFamily: 'var(--font-ariata)', fontSize: 'clamp(220px,34vw,540px)', fontWeight: 900, lineHeight: 1, userSelect: 'none', pointerEvents: 'none', color: 'transparent', WebkitTextStroke: '1px rgba(157,174,159,0.05)', letterSpacing: '-0.05em' }}>Skapa</div>

      <div className="lp3-hero-grid" style={{
        position: 'relative', zIndex: 4, flex: 1, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr',
        alignItems: 'center', gap: 'clamp(32px,5vw,80px)', maxWidth: 1380, width: '100%', margin: '0 auto',
        padding: '110px clamp(20px,5vw,60px) 72px',
      }}>
        {/* left — type-led statement */}
        <motion.div style={{ y: reduced ? 0 : copyY }}>
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 9, marginBottom: 30, padding: '7px 14px 7px 10px', borderRadius: 100, border: '1px solid rgba(157,174,159,0.22)', background: 'rgba(157,174,159,0.07)' }}
          >
            <motion.span
              animate={reduced ? undefined : { opacity: [1, 0.3, 1] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--skapa-sage)', display: 'inline-block', flexShrink: 0 }}
            />
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>AI content studio</span>
          </motion.div>

          <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(58px,9vw,140px)', lineHeight: 0.93, letterSpacing: '-0.045em', color: 'var(--skapa-bg)', margin: 0 }}>
            <MaskLine delay={0.1} reduced={reduced}>You approve.</MaskLine>
            <MaskLine delay={0.24} reduced={reduced}>
              It posts{' '}
              <em style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, color: 'var(--skapa-sage)', fontSize: '1.06em', letterSpacing: '-0.02em' }}>itself.</em>
            </MaskLine>
          </h1>

          <motion.p
            initial={reduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.6 }}
            style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(15px,1.55vw,19px)', lineHeight: 1.62, color: 'rgba(245,242,235,0.6)', maxWidth: 480, marginTop: 28 }}
          >
            Strategy, creation, scheduling and publishing — one system runs your
            entire feed. Built on your brand, sharpened by every approval.
          </motion.p>

          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.75 }}
            style={{ display: 'flex', gap: 18, marginTop: 40, flexWrap: 'wrap', alignItems: 'center' }}
          >
            <Magnetic strength={0.3}>
              <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-bg)', color: 'var(--skapa-forest)', padding: '16px 32px', borderRadius: 100, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', display: 'inline-block', boxShadow: '0 12px 40px -10px rgba(245,242,235,0.2)' }}>See plans →</a>
            </Magnetic>
            <a href="#how" className="lp3-link" style={{ textDecoration: 'none', color: 'rgba(245,242,235,0.62)', padding: '4px 0', fontSize: 15, fontWeight: 400, fontFamily: 'var(--font-body)' }}>Watch it work</a>
          </motion.div>

          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, delay: 1.0 }}
            style={{ display: 'flex', gap: 36, marginTop: 56, flexWrap: 'wrap' }}
          >
            {[['40', 'posts a month, max'], ['4', 'platforms covered'], ['0', 'briefs you write']].map(([n, l]) => (
              <div key={l} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(24px,3vw,42px)', letterSpacing: '-0.05em', color: 'var(--skapa-bg)', lineHeight: 1 }}>{n}</span>
                <span style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, letterSpacing: '0.08em', color: 'rgba(245,242,235,0.36)', textTransform: 'uppercase' }}>{l}</span>
              </div>
            ))}
          </motion.div>
        </motion.div>

        {/* right — live queue card */}
        <motion.div style={{ y: reduced ? 0 : cardY, opacity: reduced ? 1 : fade, display: 'flex', justifyContent: 'center' }}>
          <QueueCard reduced={reduced} />
        </motion.div>
      </div>

      {/* scroll cue */}
      <motion.div
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 1.4 }}
        style={{ position: 'relative', zIndex: 4, paddingBottom: 32, textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.25)' }}
      >
        <motion.div animate={reduced ? undefined : { y: [0, 8, 0] }} transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}>Scroll ↓</motion.div>
      </motion.div>
    </section>
  )
}
