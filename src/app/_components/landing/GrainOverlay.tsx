'use client'

/*
 * GrainOverlay — site-wide film grain. The tile is generated once at runtime
 * (no asset), the shimmer is a steps() CSS animation on transform — pure
 * compositor work, zero per-frame JS. Under prefers-reduced-motion the
 * animation stops but the grain stays: it's texture, not motion.
 */

import { useEffect, useRef } from 'react'

export default function GrainOverlay() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const size = 160
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(size, size)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      // brightened grayscale noise — reads as silver grain over dark sections
      const v = 120 + Math.random() * 135
      d[i] = v; d[i + 1] = v; d[i + 2] = v
      d[i + 3] = Math.random() * 255
    }
    ctx.putImageData(img, 0, 0)
    el.style.backgroundImage = `url(${canvas.toDataURL()})`
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden
      className="lp3-grain"
      style={{
        position: 'fixed', top: 0, left: 0, width: '200%', height: '200%',
        pointerEvents: 'none', zIndex: 9000, opacity: 0.05,
        backgroundRepeat: 'repeat',
      }}
    />
  )
}
