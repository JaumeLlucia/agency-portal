'use client'

/*
 * AILearning — explains the Skapa learning loop.
 * Shows how the system gets measurably better over time through
 * approvals, in a way that feels like a real differentiator, not
 * a generic AI marketing claim.
 */

import { motion, useInView } from 'framer-motion'
import { useRef } from 'react'

const EASE = [0.16, 1, 0.3, 1] as const

const LOOP_STEPS = [
  {
    n: '1',
    label: 'You have the final saying',
    body: 'Once each content piece is created, you can review it in your queue, and either approve it or flag any concern and it will get regenerated using your feedback.',
  },
  {
    n: '2',
    label: 'Intelligent alignment system',
    body: 'Every 5 approved content, the system analyses what you consistently approved and what you pushed back on, identifies a pattern and learns from its mistakes.',
  },
  {
    n: '3',
    label: 'Every post gets smarter',
    body: 'Those rules are injected into every future generation. Month 3 content is materially different from Month 1 — trained on what you have already approved.',
  },
]

const SPECIFICS = [
  'Caption length and pacing per platform',
  'Tone variations by post type and format',
  'Words and phrases that belong in your voice',
  'Visual styles consistent with your identity',
  'Formats that perform for your specific audience',
  'What triggers a revision — so it stops doing it',
]

export default function AILearning() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-80px' })

  return (
    <section ref={ref} style={{ background: 'var(--skapa-linen)', padding: 'clamp(80px,12vh,140px) clamp(20px,5vw,60px)', borderTop: '1px solid var(--skapa-border)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(40px,6vw,100px)', alignItems: 'start' }} className="learn-grid">
          {/* Left — headline + specifics */}
          <div>
            <motion.span
              initial={{ opacity: 0, y: 12 }} animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.7, ease: EASE }}
              style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500, display: 'block', marginBottom: 14 }}
            >
              How it learns
            </motion.span>

            <motion.h2
              initial={{ opacity: 0, y: 18 }} animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, ease: EASE, delay: 0.08 }}
              style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(36px,5.5vw,72px)', lineHeight: 0.96, letterSpacing: '-0.04em', color: 'var(--skapa-forest)', margin: '0 0 20px' }}
            >
              Gets better with every approval.
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 14 }} animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, ease: EASE, delay: 0.16 }}
              style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(15px,1.5vw,17px)', lineHeight: 1.7, color: 'var(--skapa-bark)', maxWidth: 480, marginBottom: 36 }}
            >
              Skapa isn&apos;t a template machine. It builds a brand model unique to you and updates it continuously — so the content your clients receive in month six is built on months of feedback, not a standing prompt.
            </motion.p>

            {/* What it specifically learns */}
            <motion.div
              initial={{ opacity: 0, y: 14 }} animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, ease: EASE, delay: 0.24 }}
            >
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500, marginBottom: 14 }}>What it learns</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 20px' }}>
                {SPECIFICS.map((s, i) => (
                  <motion.div key={s}
                    initial={{ opacity: 0, x: -10 }} animate={inView ? { opacity: 1, x: 0 } : {}}
                    transition={{ duration: 0.5, ease: EASE, delay: 0.3 + i * 0.06 }}
                    style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontFamily: 'var(--font-body)', fontSize: 13.5, color: 'var(--skapa-fg)', lineHeight: 1.5 }}
                  >
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--skapa-forest)', flexShrink: 0, marginTop: '0.45em' }} />
                    {s}
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>

          {/* Right — loop diagram + improvement chart */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {LOOP_STEPS.map((s, i) => (
              <motion.div key={s.n}
                initial={{ opacity: 0, x: 24 }} animate={inView ? { opacity: 1, x: 0 } : {}}
                transition={{ duration: 0.7, ease: EASE, delay: 0.1 + i * 0.14 }}
                style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}
              >
                {/* Connector column */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, color: 'var(--skapa-bg)' }}>{s.n}</span>
                  </div>
                  {i < LOOP_STEPS.length - 1 && (
                    <div style={{ width: 1, height: 'clamp(28px,3.5vh,44px)', background: 'var(--skapa-border)', margin: '4px 0' }} />
                  )}
                  {i === LOOP_STEPS.length - 1 && (
                    <svg width="16" height="20" viewBox="0 0 16 20" fill="none" style={{ marginTop: 4 }}>
                      <path d="M8 2 C8 2, 14 8, 8 14 C2 20, 2 14, 2 8" stroke="var(--skapa-border)" strokeWidth="1.2" fill="none" strokeDasharray="3 3"/>
                      <path d="M8 14 L6 11 M8 14 L10 11" stroke="var(--skapa-border)" strokeWidth="1.2" strokeLinecap="round"/>
                    </svg>
                  )}
                </div>
                {/* Text */}
                <div style={{ paddingBottom: i < LOOP_STEPS.length - 1 ? 'clamp(20px,3vh,32px)' : 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(17px,1.7vw,22px)', letterSpacing: '-0.02em', color: 'var(--skapa-forest)', marginBottom: 7 }}>{s.label}</div>
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(13px,1.3vw,15px)', lineHeight: 1.65, color: 'var(--skapa-bark)', margin: 0 }}>{s.body}</p>
                </div>
              </motion.div>
            ))}

            {/* Loop-back label */}
            <motion.div
              initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}}
              transition={{ duration: 0.7, ease: EASE, delay: 0.55 }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16, paddingLeft: 28 }}
            >
              <div style={{ height: 1, flex: 1, background: 'var(--skapa-border)' }} />
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-slate)', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>Loop repeats every 5 approvals</span>
              <div style={{ height: 1, flex: 1, background: 'var(--skapa-border)' }} />
            </motion.div>

            {/* Brand-match improvement chart */}
            <motion.div
              initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, ease: EASE, delay: 0.7 }}
              style={{ marginTop: 28, padding: '18px 20px', background: 'rgba(45,69,48,0.06)', border: '1px solid var(--skapa-border)', borderRadius: 16 }}
            >
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500, marginBottom: 14 }}>
                Brand match score over time
              </div>
              {[{ label: 'Month 1', pct: 56 }, { label: 'Month 2', pct: 73 }, { label: 'Month 3', pct: 88 }, { label: 'Month 6', pct: 97 }].map((b, i) => (
                <div key={b.label} style={{ marginBottom: i < 3 ? 10 : 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-bark)' }}>{b.label}</span>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, color: 'var(--skapa-forest)' }}>{b.pct}%</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: 'var(--skapa-border)', overflow: 'hidden' }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={inView ? { width: `${b.pct}%` } : { width: 0 }}
                      transition={{ duration: 1.1, ease: EASE, delay: 0.8 + i * 0.18 }}
                      style={{ height: '100%', background: 'var(--skapa-forest)', borderRadius: 3 }}
                    />
                  </div>
                </div>
              ))}
              <div style={{ marginTop: 12, fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'var(--skapa-slate)', textAlign: 'center', fontStyle: 'italic' }}>
                Each improvement cycle is triggered by 5 new approvals.
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
