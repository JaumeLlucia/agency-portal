'use client'

import { useRef, useState } from 'react'
import { motion, useInView } from 'framer-motion'

const EASE = [0.16, 1, 0.3, 1] as const

// ── Individual format cards ───────────────────────────────────────────────────

function PostCard() {
  return (
    <div style={{ width: 260, flexShrink: 0, background: '#fff', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--skapa-border)', display: 'flex', flexDirection: 'column' }}>
      {/* Mockup */}
      <div style={{ flex: 1, background: 'var(--skapa-bg)', position: 'relative', minHeight: 220, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(90deg, rgba(94,75,59,0.025) 0px, rgba(94,75,59,0.025) 1px, transparent 1px, transparent 28px)' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '40%', background: 'var(--skapa-dark)' }} />
        <div style={{ position: 'absolute', top: '26%', left: '50%', transform: 'translateX(-50%)', width: '68%', aspectRatio: '3/2', background: 'var(--skapa-forest)', borderRadius: 10, boxShadow: '0 10px 28px rgba(28,36,32,0.35)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
          <div style={{ fontFamily: 'var(--font-ariata)', fontWeight: 900, fontSize: 24, color: 'rgba(245,242,235,0.95)', letterSpacing: '-0.04em', lineHeight: 1 }}>ARCA</div>
          <div style={{ width: 24, height: 1, background: 'rgba(157,174,159,0.45)', margin: '6px 0 5px' }} />
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 6, color: 'rgba(157,174,159,0.7)', letterSpacing: '0.16em', textTransform: 'uppercase' }}>New Collection</div>
        </div>
        <div style={{ position: 'absolute', bottom: 10, left: 12, right: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 7, color: 'var(--skapa-bark)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>New arrivals</span>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-slate)' }}>↗</span>
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '14px 16px' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 4 }}>Instagram Post</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)', lineHeight: 1.5 }}>Single-image posts in your brand voice. Written, designed, scheduled.</div>
      </div>
    </div>
  )
}

function CarouselCard() {
  const slides = [
    { bg: 'var(--skapa-dark)', num: '01', title: '5 reasons your content isn\'t working', sub: 'And the simple fix.', show: true },
    { bg: '#2a3a2d', num: '02', title: 'You\'re posting without a strategy', sub: '', show: false },
    { bg: '#1e2e20', num: '03', title: 'Every format matters', sub: '', show: false },
  ]
  return (
    <div style={{ width: 300, flexShrink: 0, background: 'var(--skapa-dark)', borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(245,242,235,0.07)', display: 'flex', flexDirection: 'column' }}>
      {/* Stacked slides */}
      <div style={{ flex: 1, position: 'relative', minHeight: 220, padding: '20px 20px 28px' }}>
        {slides.map((s, i) => (
          <div key={i} style={{ position: 'absolute', left: 20 + i * 10, top: 20 + i * 7, right: 20 - i * 10, background: s.bg, borderRadius: 12, padding: '14px', border: '1px solid rgba(245,242,235,0.08)', boxShadow: '0 4px 16px rgba(0,0,0,0.25)', zIndex: slides.length - i }}>
            {i === 0 && (
              <>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 8, letterSpacing: '0.14em', color: 'rgba(157,174,159,0.65)', textTransform: 'uppercase', marginBottom: 8 }}>Slide {s.num} of 5</div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13.5, color: 'var(--skapa-bg)', lineHeight: 1.3, letterSpacing: '-0.01em' }}>{s.title}</div>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(245,242,235,0.5)', marginTop: 6 }}>{s.sub}</div>
              </>
            )}
          </div>
        ))}
        {/* Dot indicators */}
        <div style={{ position: 'absolute', bottom: 10, left: 0, right: 0, display: 'flex', gap: 4, justifyContent: 'center' }}>
          {[0,1,2,3,4].map(i => <div key={i} style={{ width: i===0?14:4, height: 4, borderRadius: 2, background: i===0?'var(--skapa-sage)':'rgba(157,174,159,0.25)' }} />)}
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '14px 16px', borderTop: '1px solid rgba(245,242,235,0.06)' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--skapa-bg)', letterSpacing: '-0.02em', marginBottom: 4 }}>Carousel</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'rgba(245,242,235,0.45)', lineHeight: 1.5 }}>Multi-slide sequences built to get saved, shared and remembered.</div>
      </div>
    </div>
  )
}

function ReelCard() {
  return (
    <div style={{ width: 200, flexShrink: 0, background: '#111a13', borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(245,242,235,0.06)', display: 'flex', flexDirection: 'column' }}>
      {/* Vertical reel mockup */}
      <div style={{ flex: 1, position: 'relative', minHeight: 270, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '14px 12px 12px' }}>
        {/* Top header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--skapa-forest)', flexShrink: 0 }} />
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 10, color: 'rgba(245,242,235,0.85)', fontWeight: 600 }}>arcaestudio</span>
          <div style={{ marginLeft: 'auto', border: '1px solid rgba(245,242,235,0.4)', borderRadius: 4, padding: '2px 7px', fontFamily: 'var(--font-body)', fontSize: 8.5, color: 'rgba(245,242,235,0.75)' }}>Follow</div>
        </div>
        {/* Center background lines suggesting video */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 0' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ width: 44, height: 44, borderRadius: '50%', border: '2px solid rgba(245,242,235,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
              <div style={{ width: 0, height: 0, borderTop: '8px solid transparent', borderBottom: '8px solid transparent', borderLeft: '14px solid rgba(245,242,235,0.7)', marginLeft: 3 }} />
            </div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'rgba(245,242,159,0.45)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>15s Reel</div>
          </div>
        </div>
        {/* Caption */}
        <div>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 9.5, color: 'rgba(245,242,235,0.82)', lineHeight: 1.5, marginBottom: 8 }}>
            Here&apos;s the one thing brands get wrong every time 🎯
          </div>
          {/* Audio waveform */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-sage)', marginRight: 3 }}>♪</span>
            {[4,9,13,7,11,15,9,6,12,8,14,10,7].map((h,i) => (
              <div key={i} style={{ width: 2, height: h, background: i<5 ? 'var(--skapa-sage)' : 'rgba(157,174,159,0.28)', borderRadius: 1 }} />
            ))}
          </div>
        </div>
        {/* Side actions */}
        <div style={{ position: 'absolute', right: 10, top: '40%', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {['♡','💬','↗'].map(icon => <span key={icon} style={{ fontSize: 15 }}>{icon}</span>)}
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(245,242,235,0.06)' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 15, color: 'var(--skapa-bg)', letterSpacing: '-0.02em', marginBottom: 3 }}>Reels & Video</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(245,242,235,0.4)', lineHeight: 1.5 }}>AI-scripted, voiced and soundtracked. Maximum reach.</div>
      </div>
    </div>
  )
}

function CampaignCard() {
  const platforms = [
    { name: 'Instagram', posts: '8 posts', reels: '2 reels', color: '#2D4530' },
    { name: 'TikTok',    posts: '6 posts', reels: '4 reels', color: '#1e2e20' },
    { name: 'LinkedIn',  posts: '5 posts', reels: '1 reel',  color: '#3a5340' },
    { name: 'Facebook',  posts: '4 posts', reels: '1 reel',  color: '#2a3a2d' },
  ]
  return (
    <div style={{ width: 310, flexShrink: 0, background: '#0e1810', borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(245,242,235,0.06)', display: 'flex', flexDirection: 'column' }}>
      {/* Campaign overview */}
      <div style={{ flex: 1, padding: '18px 18px 14px', minHeight: 230 }}>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--skapa-sage)', marginBottom: 12 }}>Campaign · Summer Launch</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {platforms.map(p => (
            <div key={p.name} style={{ background: p.color, borderRadius: 10, padding: '10px 11px', border: '1px solid rgba(245,242,235,0.07)' }}>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(245,242,235,0.88)', fontWeight: 600, marginBottom: 4 }}>{p.name}</div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'rgba(245,242,235,0.4)' }}>{p.posts}</div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'rgba(245,242,235,0.4)' }}>{p.reels}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, fontFamily: 'var(--font-body)', fontSize: 10.5, color: 'rgba(157,174,159,0.65)', textAlign: 'center' }}>
          One brief. Every platform. One thread.
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(245,242,235,0.06)' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--skapa-bg)', letterSpacing: '-0.02em', marginBottom: 4 }}>Campaign</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'rgba(245,242,235,0.4)', lineHeight: 1.5 }}>Multi-platform pushes around launches, seasons and milestones.</div>
      </div>
    </div>
  )
}

function CalendarCard() {
  const posts: Record<number, string> = {
    2:'var(--skapa-forest)', 5:'#b05a2f', 7:'var(--skapa-forest)',
    9:'#6b7b84', 12:'var(--skapa-forest)', 14:'#b05a2f',
    16:'var(--skapa-forest)', 19:'#6b7b84', 21:'var(--skapa-forest)',
    23:'#b05a2f', 26:'var(--skapa-forest)', 28:'var(--skapa-forest)', 30:'#6b7b84',
  }
  return (
    <div style={{ width: 320, flexShrink: 0, background: 'var(--skapa-linen)', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--skapa-border)', display: 'flex', flexDirection: 'column' }}>
      {/* Calendar */}
      <div style={{ flex: 1, padding: '18px 16px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--skapa-forest)' }}>June · 20 posts</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['var(--skapa-forest)','Post'],['#b05a2f','Reel'],['#6b7b84','Carousel']].map(([c,l]) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: c, flexShrink: 0 }} />
                <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-slate)' }}>{l}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px 2px' }}>
          {['M','T','W','T','F','S','S'].map((d,i) => <div key={i} style={{ fontFamily: 'var(--font-body)', fontSize: 7.5, color: 'var(--skapa-slate)', textAlign: 'center', paddingBottom: 3 }}>{d}</div>)}
          <div />
          {Array.from({length: 30}, (_,i) => i+1).map(d => (
            <div key={d} style={{ aspectRatio: '1', borderRadius: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: posts[d] ? `${posts[d]}18` : 'transparent' }}>
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 8.5, color: posts[d] ? 'var(--skapa-fg)' : 'rgba(60,60,60,0.4)', fontWeight: posts[d] ? 600 : 400 }}>{d}</span>
              {posts[d] && <div style={{ width: 3, height: 3, borderRadius: '50%', background: posts[d], marginTop: 1 }} />}
            </div>
          ))}
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '14px 16px', borderTop: '1px solid var(--skapa-border)' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 4 }}>Content Calendar</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)', lineHeight: 1.5 }}>Your full month drafted before day one. Balanced across formats and platforms.</div>
      </div>
    </div>
  )
}

function BrandVoiceCard() {
  return (
    <div style={{ width: 260, flexShrink: 0, background: '#fff', borderRadius: 20, overflow: 'hidden', border: '1px solid var(--skapa-border)', display: 'flex', flexDirection: 'column' }}>
      {/* Caption mockup */}
      <div style={{ flex: 1, padding: '18px 16px 12px', background: '#fdfcfa', minHeight: 230 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span style={{ fontFamily: 'var(--font-ariata)', fontSize: 9, color: 'var(--skapa-bg)', fontWeight: 900 }}>A</span>
          </div>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, fontWeight: 600, color: 'var(--skapa-fg)' }}>arcaestudio</span>
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-fg)', lineHeight: 1.65, marginBottom: 10 }}>
          Craft doesn&apos;t move fast.<br/>It moves with intention.
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: 'var(--skapa-fg)', lineHeight: 1.65, marginBottom: 10 }}>
          This collection started with one sketch and six months of refining. That&apos;s the only way we know. 🌿
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'var(--skapa-forest)' }}>#slowliving #craft #design #madewithcare</div>
        <div style={{ marginTop: 12, padding: '8px 10px', background: 'rgba(45,69,48,0.06)', borderRadius: 8, border: '1px solid rgba(45,69,48,0.1)' }}>
          <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'var(--skapa-forest)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 3 }}>Brand voice match</div>
          <div style={{ display: 'flex', gap: 3 }}>
            {[1,1,1,1,0.9].map((f,i) => <div key={i} style={{ height: 4, flex: 1, borderRadius: 2, background: f===1 ? 'var(--skapa-forest)' : 'rgba(45,69,48,0.25)' }} />)}
          </div>
        </div>
      </div>
      {/* Label */}
      <div style={{ padding: '14px 16px', borderTop: '1px solid var(--skapa-border)' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 16, color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 4 }}>Brand Voice</div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, color: 'var(--skapa-slate)', lineHeight: 1.5 }}>Captions and copy that sound exactly like you — written automatically.</div>
      </div>
    </div>
  )
}

const CARDS = [PostCard, CarouselCard, ReelCard, CampaignCard, CalendarCard, BrandVoiceCard]

// ── Section ───────────────────────────────────────────────────────────────────
export default function ContentShowcase() {
  const [paused, setPaused] = useState(false)
  const headerRef = useRef<HTMLDivElement>(null)
  const inView = useInView(headerRef, { once: true, margin: '-60px' })

  return (
    <section style={{ background: 'var(--skapa-dark)', padding: 'clamp(72px,10vh,120px) 0', overflow: 'hidden' }}>
      {/* Header */}
      <div ref={headerRef} style={{ padding: '0 clamp(20px,5vw,60px)', marginBottom: 'clamp(36px,5vh,56px)' }}>
        <motion.span initial={{ opacity: 0, y: 12 }} animate={inView ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.7, ease: EASE }}
          style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-sage)', fontWeight: 500, display: 'block', marginBottom: 12 }}>
          What we create
        </motion.span>
        <motion.h2 initial={{ opacity: 0, y: 18 }} animate={inView ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.8, ease: EASE, delay: 0.08 }}
          style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(36px,5.5vw,76px)', lineHeight: 0.96, letterSpacing: '-0.04em', color: 'var(--skapa-bg)', margin: 0, maxWidth: '18ch' }}>
          Every month. A full feed.
        </motion.h2>
      </div>

      {/* Auto-scroll strip — pauses on hover */}
      <div style={{ overflow: 'hidden', cursor: 'grab', userSelect: 'none' }}>
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onMouseDown={e => { e.preventDefault(); setPaused(true) }}
          onMouseUp={() => setPaused(false)}
          style={{
            display: 'flex',
            gap: 18,
            padding: '6px clamp(20px,5vw,60px) 24px',
            animation: 'offer-scroll 60s linear infinite',
            animationPlayState: paused ? 'paused' : 'running',
            width: 'max-content',
          }}
        >
          {[...CARDS, ...CARDS].map((Card, i) => (
            <Card key={i} />
          ))}
        </div>
      </div>

      {/* Fade edges */}
      <div style={{ position: 'relative', pointerEvents: 'none', marginTop: -8 }}>
        <div style={{ position: 'absolute', left: 0, top: '-100%', width: 80, height: '100%', background: 'linear-gradient(to right, var(--skapa-dark), transparent)' }} />
        <div style={{ position: 'absolute', right: 0, top: '-100%', width: 80, height: '100%', background: 'linear-gradient(to left, var(--skapa-dark), transparent)' }} />
      </div>

      {/* Hover hint */}
      <motion.div initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ duration: 1, delay: 0.5 }}
        style={{ textAlign: 'center', marginTop: 28, fontFamily: 'var(--font-body)', fontSize: 11.5, color: 'rgba(157,174,159,0.45)', letterSpacing: '0.04em' }}>
        Hover to pause · scroll to explore
      </motion.div>
    </section>
  )
}
