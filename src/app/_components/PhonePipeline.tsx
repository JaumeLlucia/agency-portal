'use client'

/*
 * PhonePipeline — the explanatory centerpiece.
 * A sticky phone scrubs through Skapa's real workflow as you scroll:
 *   Brief → Plan → Create → Review → Publish
 * Step copy advances in sync. This is what tells the visitor WHAT WE DO and
 * HOW HANDS-OFF it is — the core of what Skapa sells.
 */

import { useRef, useState } from 'react'
import { motion, AnimatePresence, useScroll, useMotionValueEvent, useTransform, useReducedMotion } from 'framer-motion'

const EASE = [0.16, 1, 0.3, 1] as const

// Inline SVGs instead of system emoji — emoji rendering varies wildly across
// platforms and breaks the CSS-composed screens.
const ic = { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const IconHeart = () => <svg {...ic} aria-hidden><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z"/></svg>
const IconChat = () => <svg {...ic} aria-hidden><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
const IconArrow = () => <svg {...ic} aria-hidden><path d="M7 17 17 7M7 7h10v10"/></svg>
const IconCheck = () => <svg {...ic} aria-hidden><path d="M20 6 9 17l-5-5"/></svg>

const STEPS = [
  { k: '01', t: 'Hand us your brand.', d: 'One conversation. Your voice, your audience, your look — and you never write a brief again.' },
  { k: '02', t: 'We map your month.', d: 'A full calendar, plotted across your platforms. Themes, formats, timing — engineered for reach.' },
  { k: '03', t: 'We make all of it.', d: 'Posts, carousels, reels. Written, designed, shot and scripted — in your world, not a template.' },
  { k: '04', t: 'You just say yes.', d: 'It all lands in one queue. Tap approve. Skapa studies every call and sharpens with each one.' },
  { k: '05', t: 'It posts itself.', d: 'On schedule. On brand. On every platform. You run the business — Skapa runs the feed.' },
]

// ── Phone frame ──────────────────────────────────────────────────────────────
function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: 'relative', width: 'min(80vw, 300px)', aspectRatio: '300/620', filter: 'drop-shadow(0 40px 80px rgba(28,36,32,0.32))' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'var(--skapa-dark)', borderRadius: 40, padding: 12 }}>
        <div style={{ position: 'relative', width: '100%', height: '100%', background: 'var(--skapa-bg)', borderRadius: 30, overflow: 'hidden' }}>
          {/* notch */}
          <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', width: 86, height: 20, background: 'var(--skapa-dark)', borderRadius: 20, zIndex: 20 }} />
          {children}
        </div>
      </div>
    </div>
  )
}

const screenWrap: React.CSSProperties = { position: 'absolute', inset: 0, padding: '40px 16px 18px', display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-body)' }
const enter = { initial: { opacity: 0, x: 24 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -24 }, transition: { duration: 0.38, ease: EASE } }
const rise = (i: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, ease: EASE, delay: 0.06 + i * 0.07 } })

function Header({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return <div style={{ fontSize: 13, fontWeight: 600, color: accent ? 'var(--skapa-forest)' : 'var(--skapa-fg)', marginBottom: 12 }}>{children}</div>
}

// ── Screens ──────────────────────────────────────────────────────────────────
function ScreenBrief() {
  const rows = [['Brand voice', 'Warm · Confident · Direct'], ['Audience', 'Founders & SMEs, 28–45'], ['Platforms', 'Instagram · TikTok'], ['Pillars', 'Craft · Behind-the-scenes']]
  return (
    <motion.div {...enter} style={screenWrap}>
      <Header>Brand setup</Header>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, color: 'var(--skapa-forest)', lineHeight: 1.15, marginBottom: 14 }}>Tell us about your brand</div>
      {rows.map((r, i) => (
        <motion.div key={r[0]} {...rise(i)} style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 12, padding: '10px 12px', marginBottom: 8 }}>
          <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--skapa-slate)' }}>{r[0]}</div>
          <div style={{ fontSize: 12.5, color: 'var(--skapa-fg)', marginTop: 2 }}>{r[1]}</div>
        </motion.div>
      ))}
      <motion.div {...rise(4)} style={{ marginTop: 'auto', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', textAlign: 'center', borderRadius: 12, padding: '11px', fontSize: 12.5, fontWeight: 500 }}>Build my brand brain</motion.div>
    </motion.div>
  )
}

function ScreenPlan() {
  const cells = Array.from({ length: 21 })
  return (
    <motion.div {...enter} style={screenWrap}>
      <Header>June · content plan</Header>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, color: 'var(--skapa-forest)', lineHeight: 1.15, marginBottom: 14 }}>20 posts, scheduled</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {cells.map((_, i) => {
          const filled = [1, 3, 4, 7, 9, 11, 14, 16, 18, 20].includes(i)
          return <motion.div key={i} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3, delay: 0.04 + i * 0.016, ease: EASE }}
            style={{ aspectRatio: '1', borderRadius: 6, background: filled ? 'var(--skapa-forest)' : 'var(--skapa-linen)' }} />
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 14, fontSize: 10.5, color: 'var(--skapa-slate)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: 3, background: 'var(--skapa-forest)' }} />Post day</span>
      </div>
      <motion.div {...rise(3)} style={{ marginTop: 'auto', background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 12, padding: '10px 12px', fontSize: 11.5, color: 'var(--skapa-bark)' }}>Reels on Tue · Carousels on Fri · balanced for reach</motion.div>
    </motion.div>
  )
}

function PostBlock() {
  return (
    <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 14, overflow: 'hidden' }}>
      {/* Instagram-style header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 10px' }}>
        <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ fontFamily: 'var(--font-ariata)', fontSize: 8, color: 'var(--skapa-bg)', fontWeight: 900, lineHeight: 1 }}>A</span>
        </div>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--skapa-fg)', flex: 1 }}>arcaestudio</span>
        <span style={{ fontSize: 14, color: 'var(--skapa-slate)', letterSpacing: '0.1em' }}>•••</span>
      </div>
      {/* Editorial post composition — luxury brand style, no real images */}
      <div style={{ width: '100%', aspectRatio: '1', background: 'var(--skapa-bg)', position: 'relative', overflow: 'hidden' }}>
        {/* Subtle line texture */}
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(90deg, rgba(94,75,59,0.025) 0px, rgba(94,75,59,0.025) 1px, transparent 1px, transparent 28px)' }} />

        {/* Dark header band */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '36%', background: 'var(--skapa-dark)' }} />

        {/* Floating product card — CSS-composed */}
        <div style={{ position: 'absolute', top: '22%', left: '50%', transform: 'translateX(-50%)', width: '70%', aspectRatio: '3/2', background: 'var(--skapa-forest)', borderRadius: 10, boxShadow: '0 12px 32px rgba(28,36,32,0.35)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
          <div style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 26, color: 'rgba(245,242,235,0.95)', letterSpacing: '-0.04em', lineHeight: 1 }}>ARCA</div>
          <div style={{ width: 28, height: 1, background: 'rgba(157,174,159,0.45)', margin: '7px 0 6px' }} />
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 6.5, color: 'rgba(157,174,159,0.72)', letterSpacing: '0.18em', textTransform: 'uppercase' }}>Spring Collection</div>
        </div>

        {/* Bottom label strip */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 7.5, color: 'var(--skapa-bark)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>New arrivals</span>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'var(--skapa-slate)' }}>↗ Shop</span>
        </div>

        {/* Decorative corner mark */}
        <div style={{ position: 'absolute', top: 10, right: 12, fontFamily: 'var(--font-body)', fontSize: 7, color: 'rgba(245,242,235,0.35)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>2025</div>
      </div>
    </div>
  )
}

function ScreenCreate() {
  return (
    <motion.div {...enter} style={screenWrap}>
      <Header>Creating post 04</Header>
      <PostBlock />
      <motion.div {...rise(1)} style={{ marginTop: 10 }}>
        <div style={{ fontSize: 11.5, color: 'var(--skapa-fg)', lineHeight: 1.5 }}>Slow mornings, considered work. The new collection is here. 🌿</div>
        <div style={{ fontSize: 11, color: 'var(--skapa-forest)', marginTop: 4 }}>#craft #slowliving #design</div>
      </motion.div>
      <motion.div {...rise(2)} style={{ marginTop: 'auto' }}>
        <div style={{ height: 4, borderRadius: 3, background: 'var(--skapa-linen)', overflow: 'hidden' }}>
          <motion.div initial={{ width: '6%' }} animate={{ width: '88%' }} transition={{ duration: 0.8, ease: EASE, delay: 0.2 }} style={{ height: '100%', background: 'var(--skapa-forest)' }} />
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--skapa-slate)', marginTop: 6 }}>Generating image · caption · hashtags…</div>
      </motion.div>
    </motion.div>
  )
}

function ScreenReview() {
  return (
    <motion.div {...enter} style={screenWrap}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Header>Ready for review</Header>
        <span style={{ fontSize: 10, background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', borderRadius: 100, padding: '3px 9px' }}>3 ready</span>
      </div>
      <PostBlock />
      <motion.div {...rise(2)} style={{ marginTop: 12, display: 'flex', gap: 8 }}>
        <div style={{ flex: 1, background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, padding: '10px', fontSize: 12, fontWeight: 500 }}><IconCheck />Approve</div>
        <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', color: 'var(--skapa-bark)', textAlign: 'center', borderRadius: 10, padding: '10px 12px', fontSize: 12 }}>Revise</div>
      </motion.div>
      <motion.div {...rise(3)} style={{ marginTop: 'auto', fontSize: 10.5, color: 'var(--skapa-slate)', textAlign: 'center' }}>Skapa learns from every approval ↑</motion.div>
    </motion.div>
  )
}

function ScreenPublish() {
  return (
    <motion.div {...enter} style={screenWrap}>
      <Header accent><span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><IconCheck />Published automatically</span></Header>
      <PostBlock />
      <motion.div {...rise(1)} style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 14, fontSize: 12, color: 'var(--skapa-fg)' }}>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><IconHeart />412</motion.span>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><IconChat />31</motion.span>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><IconArrow />3,840</motion.span>
        <span style={{ marginLeft: 'auto', fontSize: 8, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-slate)' }}>demo</span>
      </motion.div>
      <motion.div {...rise(2)} style={{ marginTop: 'auto', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', textAlign: 'center', borderRadius: 12, padding: '11px', fontSize: 12, fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--skapa-sage)' }} />Live on Instagram · 09:00
      </motion.div>
    </motion.div>
  )
}

const SCREENS = [ScreenBrief, ScreenPlan, ScreenCreate, ScreenReview, ScreenPublish]

// ── Main ─────────────────────────────────────────────────────────────────────
export default function PhonePipeline() {
  const ref = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const reduced = useReducedMotion() ?? false
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  // continuous answer to the scroll between step boundaries
  const phoneRot = useTransform(scrollYProgress, [0, 1], [-4, 4])
  const phoneDrift = useTransform(scrollYProgress, [0, 1], [10, -10])

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    const i = Math.min(STEPS.length - 1, Math.max(0, Math.floor(v * STEPS.length * 0.999)))
    if (i !== step) setStep(i)
  })

  const Screen = SCREENS[step]

  return (
    <section ref={ref} id="how" style={{ position: 'relative', height: `${STEPS.length * 100}vh`, background: 'var(--skapa-bg)' }}>
      <div style={{ position: 'sticky', top: 0, height: '100vh', display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
        <div className="pipe-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', alignItems: 'center', gap: 'clamp(24px,5vw,80px)', maxWidth: 1240, width: '100%', margin: '0 auto', padding: '0 clamp(20px,5vw,56px)' }}>
          {/* copy side */}
          <div style={{ display: 'flex' }}>
            {/* progress rail — the 500vh tunnel gets a map */}
            <div className="lp3-pipe-rail" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, marginRight: 'clamp(18px,2.5vw,34px)', alignSelf: 'stretch', paddingTop: 4 }}>
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--skapa-slate)', whiteSpace: 'nowrap' }}>0{step + 1} / 05</span>
              <div style={{ position: 'relative', flex: 1, width: 2, background: 'rgba(45,69,48,0.12)', borderRadius: 2 }}>
                <motion.div style={{ scaleY: scrollYProgress, position: 'absolute', inset: 0, transformOrigin: 'top', background: 'var(--skapa-forest)', borderRadius: 2 }} />
                {[0, 1, 2, 3, 4].map(i => (
                  <span key={i} style={{
                    position: 'absolute', top: `${(i / 4) * 100}%`, left: '50%', transform: 'translate(-50%,-50%)',
                    width: 7, height: 7, borderRadius: '50%',
                    background: step >= i ? 'var(--skapa-forest)' : 'var(--skapa-bg)',
                    border: '1px solid rgba(45,69,48,0.35)', transition: 'background 0.4s',
                  }} />
                ))}
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--skapa-forest)' }} />How Skapa works
            </span>

            <div style={{ position: 'relative', minHeight: 260, marginTop: 18 }}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={step} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18, transition: { duration: 0.3, ease: EASE } }} transition={{ duration: 0.45, ease: EASE }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'clamp(14px,2vw,26px)' }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(54px,8vw,120px)', lineHeight: 0.8, color: 'var(--skapa-forest)', opacity: 0.16, letterSpacing: '-0.04em' }}>{STEPS[step].k}</span>
                    <div style={{ paddingTop: 6 }}>
                      <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(30px,4.4vw,60px)', lineHeight: 0.98, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', margin: '0 0 16px' }}>{STEPS[step].t}</h2>
                      <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(14px,1.5vw,17px)', lineHeight: 1.65, color: 'var(--skapa-fg)', maxWidth: 400 }}>{STEPS[step].d}</p>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Double-chevron scroll cue — fades out on last step */}
            <motion.div
              animate={{ y: [0, 7, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ marginTop: 34, opacity: step < STEPS.length - 1 ? 1 : 0, transition: 'opacity 0.55s' }}
            >
              <svg width="26" height="30" viewBox="0 0 26 30" fill="none">
                <path d="M3 4L13 14L23 4" stroke="var(--skapa-forest)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.65"/>
                <path d="M3 14L13 24L23 14" stroke="var(--skapa-forest)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.22"/>
              </svg>
            </motion.div>
            </div>
          </div>

          {/* phone side */}
          <div style={{ display: 'flex', justifyContent: 'center', perspective: 1200 }}>
            <motion.div style={reduced ? undefined : { rotateY: phoneRot, y: phoneDrift }}>
              <Phone>
                <AnimatePresence initial={false}>
                  <Screen key={step} />
                </AnimatePresence>
              </Phone>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
