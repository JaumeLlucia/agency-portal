'use client'

/*
 * IntroCurtain — once-per-session entrance, LCP-safe.
 * The hero underneath is fully painted server-side; the curtain only COVERS it
 * (covered elements still record LCP — opacity-0 ones do not). The inline
 * script before the curtain runs synchronously during HTML parse, so repeat
 * visitors and reduced-motion users never see a flash.
 * Note: the inline script registers in CSP reports (script-src 'self',
 * currently Report-Only) — same category as Next.js's own bootstrap scripts;
 * CSP needs nonces before enforcement either way.
 */

import { useEffect, useRef, useState } from 'react'
import { animate } from 'framer-motion'

const SKIP_SCRIPT =
  "try{if(sessionStorage.getItem('skapa-intro')||matchMedia('(prefers-reduced-motion: reduce)').matches){" +
  "var e=document.currentScript&&document.currentScript.nextElementSibling;" +
  "if(e){e.style.display='none';}sessionStorage.setItem('skapa-intro','1');}}catch(t){}"

export default function IntroCurtain() {
  const [gone, setGone] = useState(false)
  const curtainRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let seen = false
    try { seen = !!sessionStorage.getItem('skapa-intro') } catch { /* private mode */ }
    if (seen) {
      // the inline script already hid the curtain — unmount on the next tick
      const t = setTimeout(() => { if (!cancelled) setGone(true) }, 0)
      return () => { cancelled = true; clearTimeout(t) }
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const run = async () => {
      // reveal lands on loaded type, but never blocks longer than 1.2s
      await Promise.all([
        Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]),
        new Promise(r => setTimeout(r, 350)),
      ])
      if (cancelled) return
      try { sessionStorage.setItem('skapa-intro', '1') } catch { /* private mode */ }
      const curtain = curtainRef.current
      const inner = innerRef.current
      if (!curtain) { setGone(true); return }
      if (reduced) {
        await animate(curtain, { opacity: 0 }, { duration: 0.2 })
      } else {
        if (inner) animate(inner, { y: -40, opacity: 0 }, { duration: 0.7, ease: [0.76, 0, 0.24, 1] })
        await animate(curtain, { y: '-100%' }, { duration: 1.0, ease: [0.76, 0, 0.24, 1] })
      }
      if (!cancelled) setGone(true)
    }
    run()
    return () => { cancelled = true }
  }, [])

  if (gone) return null

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SKIP_SCRIPT }} />
      <div
        ref={curtainRef}
        role="presentation"
        style={{
          position: 'fixed', inset: 0, zIndex: 9990, background: 'var(--skapa-dark)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', willChange: 'transform',
        }}
      >
        <div ref={innerRef} aria-hidden style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
          <span style={{
            fontFamily: 'var(--font-ariata)', fontWeight: 900, color: 'var(--skapa-bg)',
            fontSize: 'clamp(40px,7vw,90px)', letterSpacing: '-0.04em', lineHeight: 1, userSelect: 'none',
          }}>
            Skapa
          </span>
          <span style={{ width: 120, height: 1, background: 'rgba(157,174,159,0.25)', display: 'block', overflow: 'hidden' }}>
            <span className="lp3-curtain-fill" style={{ display: 'block', width: '100%', height: '100%', background: 'var(--skapa-sage)', transformOrigin: 'left' }} />
          </span>
        </div>
      </div>
    </>
  )
}
