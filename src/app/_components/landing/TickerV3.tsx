'use client'

/*
 * TickerV3 — dual marquee on the dark surface (the old version ran linen on
 * off-white at ~1.2:1 contrast — invisible). CSS keyframes do the loop
 * (compositor-only); framer-motion adds the studio signature: scroll-velocity
 * skew on the whole band. Decorative — aria-hidden with an sr-only fallback.
 */

import { motion, useScroll, useVelocity, useTransform, useSpring, useReducedMotion } from 'framer-motion'

const ROW1 = 'Captions · Images · Carousels · Reels · Strategy · Auto-publish · '
const ROW2 = 'Brand voice · Content calendar · Monthly plan · Posted for you · '

const rowStyle: React.CSSProperties = {
  fontFamily: 'var(--font-display)', fontWeight: 700,
  fontSize: 'clamp(38px,5.8vw,76px)', letterSpacing: '-0.035em',
  paddingRight: '1.5em', flexShrink: 0, whiteSpace: 'nowrap',
}

function Row({ text, dir, outline }: { text: string; dir: 'l' | 'r'; outline: boolean }) {
  const style: React.CSSProperties = outline
    ? { ...rowStyle, color: 'transparent', WebkitTextStroke: '1.5px rgba(157,174,159,0.55)' }
    : { ...rowStyle, color: 'rgba(245,242,235,0.92)' }
  return (
    <div
      className={dir === 'l' ? 'skapa-ticker-l' : 'skapa-ticker-r'}
      style={{ display: 'flex', whiteSpace: 'nowrap', animation: `skapa-scroll-${dir} ${dir === 'l' ? 26 : 32}s linear infinite` }}
    >
      <span style={style}>{text}</span>
      <span style={style} aria-hidden>{text}</span>
    </div>
  )
}

export default function TickerV3() {
  const reduced = useReducedMotion() ?? false
  const { scrollY } = useScroll()
  const velocity = useVelocity(scrollY)
  const skewRaw = useTransform(velocity, [-1200, 1200], [-3, 3])
  const skew = useSpring(skewRaw, { stiffness: 250, damping: 40 })

  const band = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Row text={ROW1} dir="l" outline />
      <Row text={ROW2} dir="r" outline={false} />
    </div>
  )

  return (
    <>
      <p className="lp3-sr-only">
        Skapa delivers captions, images, carousels, reels, strategy and auto-publishing —
        your brand voice, a full content calendar, a monthly plan, posted for you.
      </p>
      <div
        aria-hidden
        style={{
          background: 'var(--skapa-dark)', padding: '36px 0', overflow: 'hidden',
          borderTop: '1px solid rgba(245,242,235,0.07)', borderBottom: '1px solid rgba(245,242,235,0.07)',
          maskImage: 'linear-gradient(to right, transparent, black 7%, black 93%, transparent)',
          WebkitMaskImage: 'linear-gradient(to right, transparent, black 7%, black 93%, transparent)',
        }}
      >
        {reduced ? band : <motion.div style={{ skewX: skew }}>{band}</motion.div>}
      </div>
    </>
  )
}
