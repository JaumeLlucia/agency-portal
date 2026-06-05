'use client'

import { useRef } from 'react'
import Image from 'next/image'
import { motion, useScroll, useTransform } from 'framer-motion'

/* A media panel that expands from a framed card to near full-bleed as you scroll
 * past it — the immersive "reveal" moment. Scroll-driven (Lenis-friendly), no
 * wheel hijacking. */
export default function ScrollRevealMedia({
  src, kicker, title, sub,
}: { src: string; kicker: string; title: string; sub: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })

  const width = useTransform(scrollYProgress, [0.1, 0.55], ['46vw', '100vw'])
  const height = useTransform(scrollYProgress, [0.1, 0.55], ['56vh', '100vh'])
  const radius = useTransform(scrollYProgress, [0.1, 0.55], [22, 0])
  const imgScale = useTransform(scrollYProgress, [0, 1], [1.25, 1])
  const overlay = useTransform(scrollYProgress, [0.2, 0.6], [0.15, 0.42])
  const titleOpacity = useTransform(scrollYProgress, [0.42, 0.6], [0, 1])
  const titleY = useTransform(scrollYProgress, [0.42, 0.62], [40, 0])

  return (
    <section ref={ref} style={{ position: 'relative', height: '200vh', background: 'var(--skapa-bg)' }}>
      <div style={{ position: 'sticky', top: 0, height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <motion.div style={{ position: 'relative', width, height, borderRadius: radius, overflow: 'hidden', boxShadow: '0 50px 100px -40px rgba(28,36,32,0.5)' }}>
          <motion.div style={{ position: 'absolute', inset: 0, scale: imgScale }}>
            <Image src={src} alt={title} fill sizes="100vw" style={{ objectFit: 'cover' }} />
          </motion.div>
          <motion.div style={{ position: 'absolute', inset: 0, background: 'var(--skapa-dark)', opacity: overlay }} />

          <motion.div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 24px', opacity: titleOpacity, y: titleY }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.24em', textTransform: 'uppercase', color: 'rgba(245,242,235,0.85)', marginBottom: 18 }}>{kicker}</span>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(34px,6vw,86px)', lineHeight: 1.02, letterSpacing: '-0.02em', color: 'var(--skapa-bg)', margin: 0, maxWidth: '16ch' }}>{title}</h2>
            <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.5vw,18px)', color: 'rgba(245,242,235,0.82)', marginTop: 22, maxWidth: 540, lineHeight: 1.6 }}>{sub}</p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
