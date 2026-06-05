'use client'

import { useRef } from 'react'
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import SmoothScroll from '../_components/brand/SmoothScroll'
import LuxeHero from '../_components/LuxeHero'
import PhonePipeline from '../_components/PhonePipeline'
import ScrollRevealMedia from '../_components/ScrollRevealMedia'
import Wordmark from '../_components/brand/Wordmark'

const MANIFESTO =
  'A traditional agency costs thousands and moves slowly. Skapa replaces the overhead with intelligent pipelines — so professional, on-brand content stops being a luxury and becomes a system that runs every day.'.split(' ')

function Word({ progress, range, children }: { progress: MotionValue<number>; range: [number, number]; children: string }) {
  const color = useTransform(progress, range, ['var(--skapa-border)', 'var(--skapa-forest)'])
  return <motion.span style={{ color }}>{children}</motion.span>
}

function Manifesto() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.4'] })
  return (
    <section style={{ background: 'var(--skapa-bg)', padding: 'clamp(90px,16vh,180px) clamp(20px,5vw,56px)' }}>
      <div ref={ref} style={{ maxWidth: 1000, margin: '0 auto' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>Why Skapa</span>
        <p style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(26px,4vw,54px)', lineHeight: 1.25, letterSpacing: '-0.01em', marginTop: 24, display: 'flex', flexWrap: 'wrap', gap: '0 0.26em' }}>
          {MANIFESTO.map((w, i) => <Word key={i} progress={scrollYProgress} range={[i / MANIFESTO.length, (i + 1) / MANIFESTO.length]}>{w}</Word>)}
        </p>
      </div>
    </section>
  )
}

// Concrete "what you actually get" — explanatory, not moody.
function WhatYouGet() {
  const items = [
    ['Feed posts', 'Up to 40 a month', 'Scroll-stopping images + captions, written in your voice.'],
    ['Carousels', 'Multi-slide stories', 'Narrative carousels that teach, sell and get saved.'],
    ['Reels', 'Short-form video', 'Scripted, voiced and edited — hooks that hold attention.'],
    ['Stories', 'Always-on presence', 'Light daily touches that keep your brand visible.'],
    ['Strategy', 'Monthly calendar', 'A planned content calendar balanced for reach and rhythm.'],
    ['Publishing', 'Fully automatic', 'Scheduled and posted for you across Instagram, LinkedIn & TikTok.'],
  ]
  return (
    <section id="work" style={{ background: 'var(--skapa-dark)', color: 'var(--skapa-bg)', padding: 'clamp(90px,16vh,170px) clamp(20px,5vw,56px)' }}>
      <div style={{ maxWidth: 1240, margin: '0 auto' }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500 }}>What you get</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(32px,5vw,72px)', lineHeight: 1.04, letterSpacing: '-0.02em', margin: '18px 0 48px', maxWidth: '18ch' }}>A full content team, handled for you.</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 1, background: 'rgba(245,242,235,0.12)', border: '1px solid rgba(245,242,235,0.12)', borderRadius: 16, overflow: 'hidden' }}>
          {items.map(([t, n, d], i) => (
            <motion.div key={t} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: (i % 3) * 0.08 }}
              style={{ background: 'var(--skapa-dark)', padding: 'clamp(24px,3vw,38px)' }}>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, letterSpacing: '0.04em', color: 'var(--skapa-sage)', textTransform: 'uppercase' }}>{n}</div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 28, margin: '8px 0 10px' }}>{t}</h3>
              <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.6, color: 'rgba(245,242,235,0.7)' }}>{d}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function BrandPreviewPage() {
  return (
    <SmoothScroll>
      <main>
        <LuxeHero />
        <PhonePipeline />
        <Manifesto />
        <WhatYouGet />
        <ScrollRevealMedia
          src="/brand/showcase-wide.jpg"
          kicker="Set it, and it runs"
          title="Your brand, beautifully consistent."
          sub="Every post on-brand, every platform, every month — published while you run your business."
        />
        <footer style={{ background: 'var(--skapa-bg)', padding: '60px clamp(20px,5vw,56px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--skapa-border)' }}>
          <Wordmark size={22} />
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)' }}>Preview · Skapa identity & landing slice</span>
        </footer>
      </main>
    </SmoothScroll>
  )
}
