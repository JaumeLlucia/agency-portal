'use client'

// Adapted from 21st.dev CookiePanel pattern
// Stores preference in localStorage, links to /privacy and /terms

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

type Prefs = { necessary: boolean; analytics: boolean; marketing: boolean }

const T = {
  bg:       '#1C2420',
  fg:       '#F5F2EB',
  muted:    '#9DAE9F',
  border:   'rgba(245,242,235,0.16)',
  accent:   '#9DAE9F',
  card:     '#243029',
}

export default function LandingCookieBanner() {
  const [visible, setVisible] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>({ necessary: true, analytics: false, marketing: false })
  const contentRef = useRef<HTMLDivElement>(null)
  const [contentH, setContentH] = useState(0)

  useEffect(() => {
    if (!localStorage.getItem('skapa-cookie-consent')) {
      const t = setTimeout(() => setVisible(true), 800)
      return () => clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    if (expanded && contentRef.current) {
      setContentH(contentRef.current.scrollHeight)
    } else {
      setContentH(0)
    }
  }, [expanded])

  function accept() {
    localStorage.setItem('skapa-cookie-consent', 'all')
    setVisible(false)
  }

  function savePrefs() {
    localStorage.setItem('skapa-cookie-consent', 'custom')
    localStorage.setItem('skapa-cookie-prefs', JSON.stringify(prefs))
    setVisible(false)
  }

  function dismiss() {
    localStorage.setItem('skapa-cookie-consent', 'necessary')
    setVisible(false)
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ type: 'spring', damping: 20, stiffness: 280 }}
          role="dialog"
          aria-label="Cookie consent"
          style={{
            position: 'fixed', bottom: '24px', right: '24px',
            zIndex: 999, width: '360px', maxWidth: 'calc(100vw - 32px)',
            background: T.bg, border: `1px solid ${T.border}`,
            borderRadius: '16px', padding: '20px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
            fontFamily: "system-ui, -apple-system, sans-serif",
            color: T.fg,
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '20px' }}>🍪</span>
              <span style={{ fontSize: '14px', fontWeight: '600' }}>This site uses cookies</span>
            </div>
            <button onClick={dismiss} aria-label="Close" style={{
              background: 'transparent', border: 'none', color: T.muted,
              cursor: 'pointer', fontSize: '18px', lineHeight: 1, padding: '2px',
            }}>✕</button>
          </div>

          {/* Body */}
          <p style={{ fontSize: '12px', lineHeight: '1.65', color: T.muted, marginBottom: '16px' }}>
            We use cookies to keep you logged in and understand how people use Skapa.
            See our{' '}
            <a href="/privacy" style={{ color: T.accent, textDecoration: 'none' }}>Privacy Policy</a>
            {' '}and{' '}
            <a href="/terms" style={{ color: T.accent, textDecoration: 'none' }}>Terms of Service</a>.
          </p>

          {/* Expandable preferences */}
          <div style={{ height: contentH, overflow: 'hidden', transition: 'height 0.3s cubic-bezier(0.16,1,0.3,1)' }}>
            <div ref={contentRef}>
              {[
                { key: 'necessary' as const, label: 'Strictly necessary', desc: 'Login sessions and security. Cannot be disabled.', locked: true },
                { key: 'analytics' as const, label: 'Analytics', desc: 'Anonymous usage data to improve the product.', locked: false },
                { key: 'marketing' as const, label: 'Marketing', desc: 'Ad attribution and retargeting.', locked: false },
              ].map(row => (
                <div key={row.key} style={{
                  display: 'flex', gap: '10px', padding: '10px',
                  background: T.card, borderRadius: '8px', marginBottom: '8px',
                  border: `1px solid ${T.border}`,
                }}>
                  <button
                    disabled={row.locked}
                    onClick={() => !row.locked && setPrefs(p => ({ ...p, [row.key]: !p[row.key] }))}
                    style={{
                      flexShrink: 0, width: '18px', height: '18px',
                      borderRadius: '4px', border: `1.5px solid ${prefs[row.key] ? T.accent : T.border}`,
                      background: prefs[row.key] ? T.accent : 'transparent',
                      cursor: row.locked ? 'not-allowed' : 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#fff', fontSize: '11px',
                    }}
                    aria-pressed={prefs[row.key]}
                  >
                    {prefs[row.key] && '✓'}
                  </button>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: '500', color: T.fg }}>
                      {row.label} {row.locked && <span style={{ color: T.muted, fontWeight: '400' }}>(required)</span>}
                    </div>
                    <div style={{ fontSize: '11px', color: T.muted, marginTop: '2px' }}>{row.desc}</div>
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px', marginBottom: '4px' }}>
                <button onClick={() => setExpanded(false)} style={{
                  padding: '7px 14px', background: 'transparent', border: `1px solid ${T.border}`,
                  borderRadius: '7px', color: T.muted, fontSize: '12px', cursor: 'pointer',
                }}>Cancel</button>
                <button onClick={savePrefs} style={{
                  padding: '7px 14px', background: T.accent, border: 'none',
                  borderRadius: '7px', color: '#fff', fontSize: '12px', cursor: 'pointer',
                }}>Save preferences</button>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            <button onClick={() => setExpanded(e => !e)} style={{
              flex: 1, padding: '9px', background: T.card,
              border: `1px solid ${T.border}`, borderRadius: '8px',
              color: T.muted, fontSize: '12px', cursor: 'pointer',
            }}>
              {expanded ? 'Less options ↑' : 'Customise ↓'}
            </button>
            <button onClick={accept} style={{
              flex: 1, padding: '9px', background: T.accent, border: 'none',
              borderRadius: '8px', color: '#fff', fontSize: '12px',
              cursor: 'pointer', fontWeight: '500',
            }}>
              Accept all
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
