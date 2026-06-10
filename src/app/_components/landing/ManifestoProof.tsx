'use client'

/*
 * ManifestoProof — replaces the old "Pillars" (inward-facing brand-book copy
 * that duplicated other sections). Three beats: a scroll-scrubbed word-by-word
 * manifesto, honest count-up system stats, and three client-outcome index rows
 * (the kept Pillars layout grammar, rewritten as outcomes).
 */

import { useEffect, useMemo, useRef } from 'react'
import {
  motion, useScroll, useTransform, useMotionValue, useInView, animate,
  useReducedMotion, MotionValue,
} from 'framer-motion'

const EASE = [0.16, 1, 0.3, 1] as const

/* ── beat 1: manifesto ───────────────────────────────────────────────────── */
type Token = { text: string; serif?: boolean }

const MANIFESTO: Token[] = [
  { text: 'Most' }, { text: 'brands' }, { text: "don't" }, { text: 'have' }, { text: 'a' },
  { text: 'content' }, { text: 'problem.' }, { text: 'They' }, { text: 'have' }, { text: 'a' },
  { text: 'consistency', serif: true }, { text: 'problem.', serif: true },
  { text: 'Skapa' }, { text: 'exists' }, { text: 'so' }, { text: 'your' }, { text: 'feed' },
  { text: 'never' }, { text: 'goes', serif: true }, { text: 'quiet', serif: true }, { text: '—' },
  { text: 'every' }, { text: 'post' }, { text: 'on' }, { text: 'brand,' }, { text: 'on' },
  { text: 'schedule,' }, { text: 'every' }, { text: 'single' }, { text: 'week.' },
]

function Word({ token, index, total, progress, reduced }: {
  token: Token; index: number; total: number; progress: MotionValue<number>; reduced: boolean
}) {
  const opacity = useTransform(progress, [index / total, (index + 1) / total], [0.15, 1])
  const style: React.CSSProperties = token.serif
    ? { fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 500, color: 'var(--skapa-sage)', fontSize: '1.06em' }
    : {}
  return (
    <motion.span aria-hidden style={{ display: 'inline-block', opacity: reduced ? 1 : opacity, ...style }}>
      {token.text}&nbsp;
    </motion.span>
  )
}

/* ── beat 2: count-up stat ───────────────────────────────────────────────── */
function Stat({ target, prefix = '', suffix = '', label, index, reduced }: {
  target: number; prefix?: string; suffix?: string; label: string; index: number; reduced: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-20% 0px' })
  const count = useMotionValue(0)
  const display = useTransform(count, v => `${prefix}${Math.round(v).toLocaleString('en-US')}${suffix}`)

  useEffect(() => {
    if (!inView) return
    if (reduced) { count.set(target); return }
    const controls = animate(count, target, { duration: 1.8, ease: EASE, delay: index * 0.12 })
    return () => controls.stop()
  }, [inView, reduced, target, index, count])

  return (
    <div ref={ref} style={{ borderLeft: '1px solid rgba(245,242,235,0.1)', paddingLeft: 'clamp(16px,2vw,28px)' }}>
      <motion.span style={{
        display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700,
        fontSize: 'clamp(40px,5vw,72px)', letterSpacing: '-0.04em', lineHeight: 1,
        color: 'var(--skapa-bg)', fontVariantNumeric: 'tabular-nums',
        minWidth: `${(prefix + String(target) + suffix).length}ch`,
      }}>
        {display}
      </motion.span>
      <span style={{ display: 'block', marginTop: 10, fontFamily: 'var(--font-body)', fontSize: 11.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.4)' }}>{label}</span>
    </div>
  )
}

/* ── beat 3: outcome rows ────────────────────────────────────────────────── */
const ROWS = [
  ['01', 'Your voice, every post', 'The brand brain keeps tone, look and language identical across every platform — and tightens with each approval.'],
  ['02', 'A feed that never goes quiet', "Scheduling is the system's job. Posts land on time whether your week is calm or chaos."],
  ['03', 'Quality that compounds', 'Every approval writes a rule. Month three looks better than month one — automatically.'],
] as const

export default function ManifestoProof() {
  const reduced = useReducedMotion() ?? false
  const manifestoRef = useRef<HTMLParagraphElement>(null)
  const { scrollYProgress } = useScroll({ target: manifestoRef, offset: ['start 0.85', 'end 0.45'] })
  const fullText = useMemo(() => MANIFESTO.map(t => t.text).join(' '), [])

  return (
    <section id="why" style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', padding: 'clamp(90px,13vh,150px) clamp(20px,5vw,60px)', borderTop: '1px solid rgba(245,242,235,0.07)' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        {/* folio */}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>
          <span style={{ width: 24, height: 1, background: 'var(--skapa-sage)', display: 'inline-block' }} />03 — Why Skapa
        </span>

        {/* beat 1 — manifesto */}
        <p
          ref={manifestoRef}
          aria-label={fullText}
          style={{
            fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: 'clamp(28px,4.4vw,58px)',
            lineHeight: 1.18, letterSpacing: '-0.03em', color: 'var(--skapa-bg)',
            maxWidth: 880, margin: 'clamp(28px,4vh,44px) 0 0',
          }}
        >
          {MANIFESTO.map((t, i) => (
            <Word key={i} token={t} index={i} total={MANIFESTO.length} progress={scrollYProgress} reduced={reduced} />
          ))}
        </p>

        {/* beat 2 — proof stats */}
        {/* PLACEHOLDER METRICS — operator must confirm/replace before promoting to / */}
        <div className="lp3-proof-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'clamp(20px,3vw,40px)', margin: 'clamp(56px,8vh,90px) 0' }}>
          <Stat target={1200} suffix="+" label="posts generated to date" index={0} reduced={reduced} />
          <Stat target={2} prefix="< " suffix=" min" label="from approval to scheduled" index={1} reduced={reduced} />
          <Stat target={0} label="briefs written by clients" index={2} reduced={reduced} />
        </div>

        {/* beat 3 — outcome rows */}
        <div>
          {ROWS.map(([n, t, d], i) => (
            <motion.div
              key={t}
              className="lp3-row"
              initial={reduced ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.65, ease: EASE, delay: i * 0.06 }}
              style={{ display: 'grid', gridTemplateColumns: '52px 1fr', gap: 'clamp(16px,3.5vw,52px)', alignItems: 'baseline', padding: 'clamp(20px,2.8vw,30px) clamp(8px,1vw,14px)', borderTop: '1px solid rgba(245,242,235,0.08)' }}
            >
              <span className="lp3-row-n" style={{ fontFamily: 'var(--font-body)', fontWeight: 500, fontSize: 13, color: 'var(--skapa-sage)', opacity: 0.5, letterSpacing: '0.06em', transition: 'opacity 0.45s var(--ease-out)' }}>{n}</span>
              <div className="pillar-row" style={{ display: 'grid', gridTemplateColumns: '0.65fr 1.35fr', gap: 'clamp(14px,3vw,48px)', alignItems: 'baseline' }}>
                <h3 className="lp3-row-t" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(22px,2.6vw,36px)', letterSpacing: '-0.025em', margin: 0, transition: 'transform 0.45s var(--ease-out)' }}>{t}</h3>
                <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.4vw,16px)', lineHeight: 1.65, color: 'rgba(245,242,235,0.54)', margin: 0, maxWidth: 520 }}>{d}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
