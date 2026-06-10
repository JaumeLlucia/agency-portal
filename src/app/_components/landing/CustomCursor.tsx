'use client'

/*
 * CustomCursor — branded dot + lagging ring with contextual labels.
 * Mounts only on fine-pointer hover devices, never under reduced motion.
 * Position rides motion values (zero React renders per pointermove — the
 * only setState is label enter/leave). Elements with data-cursor="drag"|"view"
 * expand the ring around an uppercase label.
 */

import { useEffect, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'

export default function CustomCursor() {
  const [active, setActive] = useState(false)
  const [label, setLabel] = useState<string | null>(null)
  const [hidden, setHidden] = useState(true)

  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const rx = useSpring(x, { stiffness: 200, damping: 22, mass: 0.6 })
  const ry = useSpring(y, { stiffness: 200, damping: 22, mass: 0.6 })
  const scale = useMotionValue(1)
  const ringScale = useSpring(scale, { stiffness: 260, damping: 24 })

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches && window.matchMedia('(hover: hover)').matches
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!fine || reduced) return
    setActive(true)

    const onMove = (e: PointerEvent) => {
      x.set(e.clientX)
      y.set(e.clientY)
    }
    const onFirstMove = (e: PointerEvent) => {
      rx.jump(e.clientX)
      ry.jump(e.clientY)
      setHidden(false)
      window.removeEventListener('pointermove', onFirstMove)
    }
    const onOver = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest?.('[data-cursor]')
      const v = t?.getAttribute('data-cursor') || null
      setLabel(prev => (prev === v ? prev : v))
      scale.set(v ? 2.9 : 1)
    }
    const onLeaveDoc = () => setHidden(true)
    const onEnterDoc = () => setHidden(false)

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointermove', onFirstMove, { passive: true })
    document.addEventListener('pointerover', onOver, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeaveDoc)
    document.documentElement.addEventListener('pointerenter', onEnterDoc)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointermove', onFirstMove)
      document.removeEventListener('pointerover', onOver)
      document.documentElement.removeEventListener('pointerleave', onLeaveDoc)
      document.documentElement.removeEventListener('pointerenter', onEnterDoc)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!active) return null

  const common: React.CSSProperties = {
    position: 'fixed', top: 0, left: 0, pointerEvents: 'none', zIndex: 10000,
    opacity: hidden ? 0 : 1, transition: 'opacity 0.25s',
  }

  return (
    <>
      {/* dot — tracks 1:1, inverts itself over light sections */}
      <motion.div aria-hidden style={{ ...common, x, y, mixBlendMode: 'difference' }}>
        <div style={{ width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: '50%', background: 'var(--skapa-sage)' }} />
      </motion.div>
      {/* ring — the spring is the lag */}
      <motion.div aria-hidden style={{ ...common, x: rx, y: ry }}>
        <motion.div style={{
          width: 36, height: 36, marginLeft: -18, marginTop: -18, borderRadius: '50%',
          border: '1px solid rgba(157,174,159,0.65)',
          background: label ? 'rgba(28,36,32,0.55)' : 'transparent',
          scale: ringScale,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'background 0.2s',
        }}>
          <span style={{
            fontFamily: 'var(--font-body)', fontSize: 4, fontWeight: 600, letterSpacing: '0.14em',
            textTransform: 'uppercase', color: 'var(--skapa-sage)',
            opacity: label ? 1 : 0, transition: 'opacity 0.15s', userSelect: 'none',
          }}>
            {label}
          </span>
        </motion.div>
      </motion.div>
    </>
  )
}
