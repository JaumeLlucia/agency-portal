'use client'

/*
 * FooterV3 — the closing scene. Dark surface bookending the hero: oversized
 * final CTA, giant parallax wordmark, real link columns (socials are
 * placeholders pending real profiles), local-time line.
 */

import { useEffect, useRef, useState } from 'react'
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion'
import Magnetic from '../brand/Magnetic'
import Wordmark from '../brand/Wordmark'

const REVEAL = [0.22, 1, 0.36, 1] as const

const LIGHT_LOGO_FILTER = { filter: 'brightness(0) invert(1) sepia(0.3) saturate(0.5) brightness(1.3)' }

export default function FooterV3() {
  const reduced = useReducedMotion() ?? false
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end end'] })
  const markY = useTransform(scrollYProgress, [0, 1], [60, 0])

  const [time, setTime] = useState('—:—')
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
    const tick = () => setTime(fmt.format(new Date()))
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [])

  const colHead: React.CSSProperties = { fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500, marginBottom: 16 }
  const link: React.CSSProperties = { fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(245,242,235,0.62)', textDecoration: 'none' }

  return (
    <footer ref={ref} style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', overflow: 'hidden', position: 'relative', padding: 'clamp(90px,14vh,160px) clamp(20px,5vw,60px) 36px', borderTop: '1px solid rgba(245,242,235,0.07)' }}>
      {/* giant parallax watermark — bookends the hero */}
      <motion.div aria-hidden style={{
        y: reduced ? 0 : markY,
        position: 'absolute', bottom: '-8%', left: '50%', translateX: '-50%',
        fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 'clamp(180px,28vw,460px)',
        lineHeight: 1, whiteSpace: 'nowrap', userSelect: 'none', pointerEvents: 'none',
        color: 'transparent', WebkitTextStroke: '1px rgba(157,174,159,0.07)', letterSpacing: '-0.05em',
      }}>
        Skapa
      </motion.div>

      <div style={{ maxWidth: 1280, margin: '0 auto', position: 'relative', zIndex: 2 }}>
        {/* final CTA beat */}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>
          <span style={{ width: 24, height: 1, background: 'var(--skapa-sage)', display: 'inline-block' }} />05 — Start
        </span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(44px,7vw,110px)', letterSpacing: '-0.045em', lineHeight: 0.95, margin: '20px 0 0', overflow: 'hidden' }}>
          <motion.span
            style={{ display: 'block', transformOrigin: 'left bottom' }}
            initial={reduced ? false : { y: '110%', rotate: 3 }}
            whileInView={{ y: '0%', rotate: 0 }}
            viewport={{ once: true, margin: '-10% 0px' }}
            transition={{ duration: 1.0, ease: REVEAL }}
          >
            Let your feed run{' '}
            <em style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, color: 'var(--skapa-sage)', fontSize: '1.06em', letterSpacing: '-0.02em' }}>itself.</em>
          </motion.span>
        </h2>
        <div style={{ display: 'flex', gap: 22, marginTop: 36, flexWrap: 'wrap', alignItems: 'center' }}>
          <Magnetic strength={0.3}>
            <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-bg)', color: 'var(--skapa-forest)', padding: '18px 36px', borderRadius: 100, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', display: 'inline-block' }}>Start your retainer →</a>
          </Magnetic>
          <a href="#contact" className="lp3-link" style={{ textDecoration: 'none', color: 'rgba(245,242,235,0.62)', fontSize: 15, fontFamily: 'var(--font-body)', padding: '4px 0' }}>or just say hello</a>
        </div>

        {/* link columns */}
        <div className="lp3-footer-grid" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1.2fr', gap: 'clamp(28px,4vw,56px)', marginTop: 'clamp(64px,9vh,110px)', paddingBottom: 44 }}>
          <div>
            <Wordmark size={30} style={LIGHT_LOGO_FILTER} />
            <p style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, fontSize: 20, color: 'rgba(245,242,235,0.55)', marginTop: 14, letterSpacing: '-0.01em' }}>Built to create.</p>
          </div>
          <div>
            <div style={colHead}>Site</div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {[['How it works', '#how'], ['Pricing', '#pricing'], ['Contact', '#contact']].map(([l, h]) => (
                <a key={h} href={h} className="lp3-link" style={link}>{l}</a>
              ))}
            </nav>
          </div>
          <div>
            <div style={colHead}>Social</div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {/* PLACEHOLDER hrefs — replace with real profiles before promoting to / */}
              {[['Instagram', '#'], ['TikTok', '#'], ['LinkedIn', '#']].map(([l, h]) => (
                <a key={l} href={h} className="lp3-link" style={link}>{l}</a>
              ))}
            </nav>
          </div>
          <div>
            <div style={colHead}>Contact</div>
            {/* PLACEHOLDER email — confirm the real inbox before promoting to / */}
            <a href="mailto:hello@skapa.studio" className="lp3-link" style={{ ...link, display: 'inline-block' }}>hello@skapa.studio</a>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'rgba(245,242,235,0.38)', marginTop: 14 }}>
              Operating from Europe — {time}
            </p>
          </div>
        </div>

        {/* bottom bar */}
        <div style={{ borderTop: '1px solid rgba(245,242,235,0.08)', paddingTop: 22, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'rgba(245,242,235,0.38)' }}>
          <span>© {new Date().getFullYear()} Skapa — AI-powered content studio.</span>
          <span style={{ display: 'flex', gap: 18 }}>
            <a href="/privacy" className="lp3-link" style={{ ...link, fontSize: 12.5, color: 'rgba(245,242,235,0.38)' }}>Privacy</a>
            <a href="/terms" className="lp3-link" style={{ ...link, fontSize: 12.5, color: 'rgba(245,242,235,0.38)' }}>Terms</a>
          </span>
        </div>
      </div>
    </footer>
  )
}
