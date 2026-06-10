'use client'

/*
 * ShowcaseV3 — the proof engine. A pinned horizontal gallery of demo-brand
 * feed tiles, every pixel CSS-composed (zero images, zero bandwidth, honest
 * "composed by Skapa" labelling instead of recycled stock JPGs).
 * Desktop: sticky scroll-jack, ~1px vertical per 1px horizontal travel.
 * Mobile / reduced-motion: a native scroll-snap row — a feed you swipe.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, useScroll, useTransform, useMotionValue, MotionValue, useReducedMotion } from 'framer-motion'
import Magnetic from '../brand/Magnetic'

const REVEAL = [0.22, 1, 0.36, 1] as const

/* ── demo brand data ─────────────────────────────────────────────────────── */
type Cell =
  | { t: 'solid'; bg: string }
  | { t: 'band'; bg: string; band: string }
  | { t: 'logo'; bg: string; fg: string; text: string }
  | { t: 'micro'; bg: string; fg: string; label: string }
  | { t: 'lines'; bg: string; line: string }

type Brand = {
  name: string
  tag: string
  surface: string
  mark: { bg: string; fg: string }
  cells: Cell[]
}

const BRANDS: Brand[] = [
  {
    name: 'ARCA', tag: 'Atelier · IG · 20 posts/mo', surface: '#1E2620',
    mark: { bg: '#2D4530', fg: '#E1DBC9' },
    cells: [
      { t: 'logo', bg: '#141D17', fg: '#E1DBC9', text: 'ARCA' },
      { t: 'solid', bg: '#E1DBC9' },
      { t: 'band', bg: '#F5F2EB', band: '#2D4530' },
      { t: 'micro', bg: '#2D4530', fg: '#E1DBC9', label: 'SS26' },
      { t: 'lines', bg: '#E1DBC9', line: 'rgba(45,69,48,0.35)' },
      { t: 'solid', bg: '#141D17' },
      { t: 'band', bg: '#141D17', band: '#E1DBC9' },
      { t: 'logo', bg: '#F5F2EB', fg: '#2D4530', text: 'A' },
      { t: 'solid', bg: '#2D4530' },
    ],
  },
  {
    name: 'NOIR', tag: 'Café · IG + TikTok · 12 posts/mo', surface: '#1C1916',
    mark: { bg: '#171311', fg: '#EDE4D3' },
    cells: [
      { t: 'solid', bg: '#171311' },
      { t: 'logo', bg: '#EDE4D3', fg: '#171311', text: 'NOIR' },
      { t: 'micro', bg: '#A9744B', fg: '#EDE4D3', label: 'Roast 04' },
      { t: 'band', bg: '#EDE4D3', band: '#A9744B' },
      { t: 'solid', bg: '#A9744B' },
      { t: 'lines', bg: '#171311', line: 'rgba(237,228,211,0.18)' },
      { t: 'logo', bg: '#171311', fg: '#A9744B', text: 'N' },
      { t: 'solid', bg: '#EDE4D3' },
      { t: 'band', bg: '#A9744B', band: '#171311' },
    ],
  },
  {
    name: 'TERRA', tag: 'Ceramics · IG · 8 posts/mo', surface: '#231E18',
    mark: { bg: '#5E4B3B', fg: '#E6DCCB' },
    cells: [
      { t: 'band', bg: '#E6DCCB', band: '#B08968' },
      { t: 'solid', bg: '#B08968' },
      { t: 'logo', bg: '#5E4B3B', fg: '#E6DCCB', text: 'TERRA' },
      { t: 'solid', bg: '#E6DCCB' },
      { t: 'micro', bg: '#B08968', fg: '#5E4B3B', label: 'Kiln nº7' },
      { t: 'lines', bg: '#E6DCCB', line: 'rgba(94,75,59,0.3)' },
      { t: 'solid', bg: '#5E4B3B' },
      { t: 'band', bg: '#B08968', band: '#E6DCCB' },
      { t: 'logo', bg: '#E6DCCB', fg: '#B08968', text: 'T' },
    ],
  },
  {
    name: 'VELA', tag: 'Wellness · IG + LinkedIn · 16 posts/mo', surface: '#1D2622',
    mark: { bg: '#243B2F', fg: '#DCE3DC' },
    cells: [
      { t: 'micro', bg: '#9DAE9F', fg: '#243B2F', label: 'Breathe' },
      { t: 'solid', bg: '#243B2F' },
      { t: 'band', bg: '#DCE3DC', band: '#9DAE9F' },
      { t: 'logo', bg: '#243B2F', fg: '#DCE3DC', text: 'VELA' },
      { t: 'solid', bg: '#DCE3DC' },
      { t: 'logo', bg: '#9DAE9F', fg: '#243B2F', text: 'V' },
      { t: 'lines', bg: '#DCE3DC', line: 'rgba(36,59,47,0.25)' },
      { t: 'band', bg: '#243B2F', band: '#9DAE9F' },
      { t: 'solid', bg: '#9DAE9F' },
    ],
  },
]

/* ── cells ───────────────────────────────────────────────────────────────── */
function CellBox({ c }: { c: Cell }) {
  const base: React.CSSProperties = { aspectRatio: '1', borderRadius: 4, overflow: 'hidden', position: 'relative' }
  switch (c.t) {
    case 'solid':
      return <div className="lp3-cell" style={{ ...base, background: c.bg }} />
    case 'band':
      return (
        <div className="lp3-cell" style={{ ...base, background: c.bg }}>
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '38%', background: c.band }} />
        </div>
      )
    case 'logo':
      return (
        <div className="lp3-cell" style={{ ...base, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: c.text.length > 1 ? 13 : 18, color: c.fg, letterSpacing: '-0.02em' }}>{c.text}</span>
        </div>
      )
    case 'micro':
      return (
        <div className="lp3-cell" style={{ ...base, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 6.5, letterSpacing: '0.22em', textTransform: 'uppercase', color: c.fg }}>{c.label}</span>
        </div>
      )
    case 'lines':
      return <div className="lp3-cell" style={{ ...base, background: c.bg, backgroundImage: `repeating-linear-gradient(90deg, ${c.line} 0px, ${c.line} 1px, transparent 1px, transparent 9px)` }} />
  }
}

/* ── tiles ───────────────────────────────────────────────────────────────── */
function BrandTile({ brand, index, progress }: { brand: Brand; index: number; progress: MotionValue<number> | null }) {
  const dir = index % 2 === 0 ? 1 : -1
  const still = useMotionValue(0)
  const innerX = useTransform(progress ?? still, [0, 1], [10 * dir, -18 * dir])
  return (
    <div className="lp3-tile" style={{
      width: 'clamp(280px,32vw,440px)', flexShrink: 0, borderRadius: 20, overflow: 'hidden',
      border: '1px solid rgba(245,242,235,0.09)', background: brand.surface,
      display: 'flex', flexDirection: 'column', scrollSnapAlign: 'start',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 18px' }}>
        <span style={{ width: 26, height: 26, borderRadius: '50%', background: brand.mark.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 11, color: brand.mark.fg, lineHeight: 1 }}>{brand.name[0]}</span>
        </span>
        <span style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 13, letterSpacing: '0.04em', color: 'rgba(245,242,235,0.9)', flex: 1 }}>{brand.name}</span>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(245,242,235,0.42)', letterSpacing: '0.04em' }}>{brand.tag}</span>
      </div>
      <motion.div style={{ x: progress ? innerX : 0, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3, padding: '0 14px' }}>
        {brand.cells.map((c, i) => <CellBox key={i} c={c} />)}
      </motion.div>
      <div style={{ padding: '13px 18px 15px', fontFamily: 'var(--font-body)', fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.35)' }}>
        Demo brand · composed by Skapa
      </div>
    </div>
  )
}

function CtaTile() {
  return (
    <div style={{
      width: 'clamp(280px,32vw,440px)', flexShrink: 0, borderRadius: 20,
      border: '1px dashed rgba(157,174,159,0.35)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 14, padding: 32, scrollSnapAlign: 'start', minHeight: 320,
    }}>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 28, letterSpacing: '-0.02em', color: 'var(--skapa-bg)' }}>Your brand here</span>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 13.5, color: 'rgba(245,242,235,0.45)' }}>Slots open monthly</span>
      <Magnetic strength={0.3}>
        <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-bg)', color: 'var(--skapa-forest)', padding: '13px 28px', borderRadius: 100, fontSize: 14, fontWeight: 600, fontFamily: 'var(--font-body)', display: 'inline-block' }}>Start →</a>
      </Magnetic>
    </div>
  )
}

/* ── section ─────────────────────────────────────────────────────────────── */
function Header() {
  return (
    <div style={{ padding: '0 clamp(20px,5vw,60px)', marginBottom: 'clamp(28px,4vh,44px)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
      <div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>
          <span style={{ width: 24, height: 1, background: 'var(--skapa-sage)', display: 'inline-block' }} />02 — The work
        </span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(34px,5vw,64px)', letterSpacing: '-0.04em', lineHeight: 0.97, color: 'var(--skapa-bg)', margin: '12px 0 0', maxWidth: '16ch', overflow: 'hidden' }}>
          <motion.span
            style={{ display: 'block', transformOrigin: 'left bottom' }}
            initial={{ y: '110%', rotate: 3 }}
            whileInView={{ y: '0%', rotate: 0 }}
            viewport={{ once: true, margin: '-10% 0px' }}
            transition={{ duration: 0.9, ease: REVEAL }}
          >
            Every month, a full feed.
          </motion.span>
        </h2>
      </div>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'rgba(245,242,235,0.4)' }}>Demo brands — composed by the Skapa pipeline</span>
    </div>
  )
}

export default function ShowcaseV3() {
  const reduced = useReducedMotion() ?? false
  const [pinned, setPinned] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 861px)')
    const apply = () => setPinned(mq.matches && !reduced)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [reduced])

  useLayoutEffect(() => {
    if (!pinned) return
    const measure = () => {
      const tw = trackRef.current?.scrollWidth ?? 0
      const vw = document.documentElement.clientWidth
      setShift(Math.max(0, tw - vw + 80))
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (trackRef.current) ro.observe(trackRef.current)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [pinned])

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] })
  const x = useTransform(scrollYProgress, [0, 1], [0, -shift])

  const tiles = (
    <>
      {BRANDS.map((b, i) => <BrandTile key={b.name} brand={b} index={i} progress={pinned ? scrollYProgress : null} />)}
      <CtaTile />
      <div style={{ flexShrink: 0, width: 40 }} aria-hidden />
    </>
  )

  if (!pinned) {
    // native swipe row — mobile + reduced motion (a feed you swipe, like the product)
    return (
      <section style={{ background: 'var(--skapa-dark)', padding: 'clamp(70px,10vh,110px) 0' }}>
        <Header />
        <div className="lp3-showcase-scroll" style={{ display: 'flex', gap: 'clamp(16px,2vw,28px)', overflowX: 'auto', padding: '4px clamp(20px,5vw,60px) 12px', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}>
          {tiles}
        </div>
      </section>
    )
  }

  return (
    <section ref={sectionRef} style={{ background: 'var(--skapa-dark)', position: 'relative', height: `calc(100svh + ${shift || 1600}px)` }}>
      <div data-cursor="drag" style={{ position: 'sticky', top: 0, height: '100svh', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <Header />
        <motion.div ref={trackRef} style={{ x, display: 'flex', gap: 'clamp(16px,2vw,28px)', paddingLeft: 'clamp(20px,5vw,60px)', alignItems: 'stretch' }}>
          {tiles}
        </motion.div>
      </div>
    </section>
  )
}
