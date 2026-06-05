'use client'

import { useRef } from 'react'
import Image from 'next/image'
import { motion, useMotionValue, useSpring, useTransform, useScroll } from 'framer-motion'
import { Spotlight } from '@/components/ui/spotlight'
import Magnetic from './brand/Magnetic'

const EASE = [0.16, 1, 0.3, 1] as const

function MaskLine({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <span style={{ display: 'block', overflow: 'hidden', paddingBottom: '0.06em' }}>
      <motion.span style={{ display: 'block' }} initial={{ y: '115%' }} animate={{ y: '0%' }}
        transition={{ duration: 1.05, ease: EASE, delay }}>
        {children}
      </motion.span>
    </span>
  )
}

export default function LuxeHero() {
  const ref = useRef<HTMLElement>(null)

  // pointer parallax
  const px = useMotionValue(0), py = useMotionValue(0)
  const sx = useSpring(px, { stiffness: 50, damping: 18 })
  const sy = useSpring(py, { stiffness: 50, damping: 18 })
  const phoneX = useTransform(sx, [-1, 1], [-28, 28])
  const phoneY = useTransform(sy, [-1, 1], [-20, 20])
  const cardX = useTransform(sx, [-1, 1], [22, -22])
  const cardY = useTransform(sy, [-1, 1], [16, -16])
  const headX = useTransform(sx, [-1, 1], [8, -8])

  // scroll parallax (media drifts as you leave)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const mediaScroll = useTransform(scrollYProgress, [0, 1], [0, -90])
  const fadeOut = useTransform(scrollYProgress, [0, 0.8], [1, 0])

  function onMove(e: React.PointerEvent) {
    const r = ref.current?.getBoundingClientRect(); if (!r) return
    px.set(((e.clientX - r.left) / r.width) * 2 - 1)
    py.set(((e.clientY - r.top) / r.height) * 2 - 1)
  }

  return (
    <section ref={ref} onPointerMove={onMove}
      style={{ position: 'relative', minHeight: '100svh', background: 'var(--skapa-bg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <Spotlight size={460} />

      {/* hero grid */}
      <div className="luxe-grid" style={{ position: 'relative', zIndex: 4, flex: 1, display: 'grid', gridTemplateColumns: '1.05fr 0.95fr', alignItems: 'center', gap: 'clamp(24px,4vw,64px)', maxWidth: 1280, width: '100%', margin: '0 auto', padding: '0 clamp(20px,5vw,56px)' }}>
        {/* left — copy */}
        <div>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.4 }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 26, fontWeight: 500 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--skapa-forest)' }} />
            AI Content Studio
          </motion.span>

          <motion.h1 style={{ x: headX, fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(44px,6.4vw,104px)', lineHeight: 0.98, letterSpacing: '-0.02em', color: 'var(--skapa-forest)', margin: 0 }}>
            <MaskLine delay={0.12}>Content that</MaskLine>
            <MaskLine delay={0.24}><span style={{ fontStyle: 'italic', color: 'var(--skapa-bark)' }}>grows</span> your</MaskLine>
            <MaskLine delay={0.36}>brand.</MaskLine>
          </motion.h1>

          <motion.p initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.6 }}
            style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(15px,1.5vw,18px)', lineHeight: 1.65, color: 'var(--skapa-fg)', maxWidth: 440, marginTop: 28 }}>
            Strategy, creation, scheduling and publishing — handled end-to-end through
            AI-optimised pipelines. Agency-grade content, every platform, every month.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.76 }}
            style={{ display: 'flex', gap: 14, marginTop: 36, flexWrap: 'wrap', alignItems: 'center' }}>
            <Magnetic strength={0.35}>
              <a href="#pricing" style={{ textDecoration: 'none', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', padding: '17px 32px', borderRadius: 100, fontSize: 15, fontWeight: 500, fontFamily: 'var(--font-body)', display: 'inline-block', boxShadow: '0 14px 36px rgba(45,69,48,0.26)' }}>See plans →</a>
            </Magnetic>
            <a href="#how" style={{ textDecoration: 'none', color: 'var(--skapa-forest)', padding: '17px 8px', fontSize: 15, fontWeight: 500, fontFamily: 'var(--font-body)', borderBottom: '1px solid var(--skapa-border)' }}>How it works</a>
          </motion.div>

          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 1 }}
            style={{ marginTop: 44, fontFamily: 'var(--font-body)', fontSize: 13, color: 'var(--skapa-slate)', letterSpacing: '0.03em' }}>
            Instagram · LinkedIn · TikTok — published automatically
          </motion.div>
        </div>

        {/* right — real media stage */}
        <motion.div style={{ position: 'relative', height: 'min(76vh, 620px)', y: mediaScroll, opacity: fadeOut }}>
          {/* phone product */}
          <motion.div style={{ position: 'absolute', top: '50%', left: '50%', x: phoneX, y: phoneY, translateX: '-50%', translateY: '-50%', width: 'min(78%, 340px)', aspectRatio: '9/16', borderRadius: 28, overflow: 'hidden', boxShadow: '0 50px 90px -30px rgba(28,36,32,0.5)' }}
            initial={{ opacity: 0, scale: 0.94, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 1.1, ease: EASE, delay: 0.3 }}>
            <Image src="/brand/content-phone.jpg" alt="Skapa-generated content on a phone" fill priority sizes="(max-width:900px) 70vw, 340px" style={{ objectFit: 'cover' }} />
          </motion.div>

          {/* floating real "post" card — the actual product */}
          <motion.div style={{ position: 'absolute', top: '12%', right: '-2%', x: cardX, y: cardY, width: 'min(46%, 210px)', background: '#fff', borderRadius: 16, padding: 10, boxShadow: '0 26px 56px -20px rgba(28,36,32,0.42)', border: '1px solid var(--skapa-border)' }}
            initial={{ opacity: 0, y: 26, rotate: -3 }} animate={{ opacity: 1, y: 0, rotate: -2 }} transition={{ duration: 1, ease: EASE, delay: 0.7 }}>
            <div style={{ position: 'relative', width: '100%', aspectRatio: '4/5', borderRadius: 9, overflow: 'hidden' }}>
              <Image src="/brand/hero-still.jpg" alt="Generated brand post" fill sizes="210px" style={{ objectFit: 'cover' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 4px 2px', fontFamily: 'var(--font-body)' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--skapa-fg)' }}>yourbrand</span>
              <span style={{ fontSize: 10, color: 'var(--skapa-slate)' }}>❤ 412 · ↗ 3.8k</span>
            </div>
          </motion.div>

          {/* floating status chip */}
          <motion.div style={{ position: 'absolute', bottom: '10%', left: '-2%', x: cardX, background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', borderRadius: 100, padding: '10px 18px', fontFamily: 'var(--font-body)', fontSize: 12.5, fontWeight: 500, boxShadow: '0 18px 40px -16px rgba(45,69,48,0.6)', display: 'flex', alignItems: 'center', gap: 8 }}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease: EASE, delay: 0.9 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--skapa-sage)' }} />
            Auto-published · 09:00
          </motion.div>
        </motion.div>
      </div>

      {/* scroll cue */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 1.1 }}
        style={{ position: 'relative', zIndex: 4, textAlign: 'center', paddingBottom: 26, fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--skapa-slate)' }}>
        <motion.div animate={{ y: [0, 7, 0] }} transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}>Scroll ↓</motion.div>
      </motion.div>
    </section>
  )
}
