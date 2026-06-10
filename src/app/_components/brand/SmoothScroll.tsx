'use client'

/* Lenis momentum smooth-scroll — the premium "weight" that signals a serious site.
 * Driven from framer-motion's frame loop (not its own rAF) so scroll mutation and
 * scroll-scrubbed transforms (useScroll/useTransform) update in the same frame tick —
 * otherwise scrubbed sections read last frame's position and judder on fast flicks.
 * Disables itself under prefers-reduced-motion. */

import { useEffect } from 'react'
import { frame, cancelFrame } from 'framer-motion'
import Lenis from 'lenis'

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const lenis = new Lenis({
      duration: 1.1,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.6,
      autoRaf: false,
    })

    const update = (data: { timestamp: number }) => {
      lenis.raf(data.timestamp)
    }
    frame.update(update, true)

    // anchor links route through Lenis
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement)?.closest('a[href^="#"]') as HTMLAnchorElement | null
      if (!a) return
      const id = a.getAttribute('href')!
      if (id.length > 1) {
        const el = document.querySelector(id)
        if (el) { e.preventDefault(); lenis.scrollTo(el as HTMLElement, { offset: -72 }) }
      }
    }
    document.addEventListener('click', onClick)

    return () => {
      cancelFrame(update)
      document.removeEventListener('click', onClick)
      lenis.destroy()
    }
  }, [])

  return <>{children}</>
}
