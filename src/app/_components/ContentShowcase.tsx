'use client'

/*
 * ContentShowcase — shows what Skapa actually produces.
 * Five format cards in an asymmetric grid, each with a CSS-composed
 * visual mockup that demonstrates the content type.
 * No stock photos — every visual is composed in CSS/SVG so it reads
 * as a genuine content sample, not a lifestyle filler image.
 */

import { motion } from 'framer-motion'

const EASE = [0.16, 1, 0.3, 1] as const

// ── Individual format mockups ─────────────────────────────────────────────────

function PostMockup() {
  return (
    <div style={{ background: 'var(--skapa-bg)', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--skapa-border)', width: '100%', maxWidth: 260 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px' }}>
        <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--skapa-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <span style={{ fontFamily: 'var(--font-ariata)', fontSize: 9, color: 'var(--skapa-bg)', fontWeight: 900 }}>S</span>
        </div>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, color: 'var(--skapa-fg)' }}>yourbrand</span>
        <span style={{ marginLeft: 'auto', fontSize: 15, color: 'var(--skapa-slate)', letterSpacing: '0.1em' }}>•••</span>
      </div>
      {/* Post image area */}
      <div style={{ aspectRatio: '1', background: 'linear-gradient(148deg, #192c1c 0%, var(--skapa-forest) 55%, #3a5340 100%)', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'absolute', top: '-18%', left: '-14%', width: '62%', aspectRatio: '1', borderRadius: '50%', border: '1px solid rgba(157,174,159,0.2)' }} />
        <div style={{ position: 'absolute', bottom: '-14%', right: '-8%', width: '50%', aspectRatio: '1', borderRadius: '50%', border: '1px solid rgba(245,242,235,0.08)' }} />
        <div style={{ textAlign: 'center', padding: '0 16px', zIndex: 1 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'rgba(245,242,235,0.92)', lineHeight: 1.3, letterSpacing: '-0.01em' }}>Slow mornings,<br />considered work.</div>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
            <div style={{ width: 20, height: 1, background: 'rgba(157,174,159,0.5)' }} />
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'rgba(157,174,159,0.75)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>New collection</span>
            <div style={{ width: 20, height: 1, background: 'rgba(157,174,159,0.5)' }} />
          </div>
        </div>
      </div>
      <div style={{ padding: '10px 12px' }}>
        <div style={{ display: 'flex', gap: 12, fontSize: 16, color: 'var(--skapa-fg)', marginBottom: 7 }}>
          <span>♡</span><span style={{ fontSize: 14 }}>💬</span><span>↗</span>
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'var(--skapa-fg)', lineHeight: 1.5 }}>
          <strong>yourbrand</strong> Craft takes patience. The kind that doesn&apos;t show up in a hurry. 🌿
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'var(--skapa-forest)', marginTop: 4 }}>#craft #slowliving #design</div>
      </div>
    </div>
  )
}

function CarouselMockup() {
  const cards = [
    { bg: 'var(--skapa-dark)', title: '5 things that kill your Instagram reach', sub: 'And what to do instead.' },
    { bg: '#2a3a2d', title: '01. Posting without a strategy', sub: '' },
    { bg: '#1e2e20', title: '02. Ignoring your best formats', sub: '' },
  ]
  return (
    <div style={{ position: 'relative', height: 180 }}>
      {cards.map((c, i) => (
        <div key={i} style={{ position: 'absolute', left: i * 12, top: i * 8, width: `calc(100% - ${i * 24}px)`, zIndex: cards.length - i, background: c.bg, borderRadius: 12, padding: '18px 16px', border: '1px solid rgba(245,242,235,0.1)', boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }}>
          {i === 0 && (
            <>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(157,174,159,0.7)', marginBottom: 8 }}>Slide 1 of 5</div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 14, color: 'var(--skapa-bg)', lineHeight: 1.3, letterSpacing: '-0.01em' }}>{c.title}</div>
              <div style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'rgba(245,242,235,0.55)', marginTop: 6 }}>{c.sub}</div>
            </>
          )}
        </div>
      ))}
      {/* Dot indicators */}
      <div style={{ position: 'absolute', bottom: -20, left: 0, right: 0, display: 'flex', gap: 5, justifyContent: 'center' }}>
        {[0,1,2,3,4].map(i => (
          <div key={i} style={{ width: i === 0 ? 16 : 5, height: 5, borderRadius: 3, background: i === 0 ? 'var(--skapa-forest)' : 'var(--skapa-linen)', transition: 'all 0.3s' }} />
        ))}
      </div>
    </div>
  )
}

function ReelMockup() {
  return (
    <div style={{ width: '100%', maxWidth: 120, background: 'var(--skapa-dark)', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(245,242,235,0.1)', aspectRatio: '9/16', position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '10px 10px 12px' }}>
      {/* Screen content */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <div style={{ width: 16, height: 16, borderRadius: '50%', background: 'var(--skapa-forest)', flexShrink: 0 }} />
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'rgba(245,242,235,0.8)', fontWeight: 600 }}>yourbrand</span>
        <div style={{ marginLeft: 'auto', background: 'transparent', border: '1px solid rgba(245,242,235,0.4)', borderRadius: 4, padding: '2px 6px', fontFamily: 'var(--font-body)', fontSize: 8, color: 'rgba(245,242,235,0.8)' }}>Follow</div>
      </div>
      {/* Caption overlay */}
      <div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: 9.5, color: 'rgba(245,242,235,0.88)', lineHeight: 1.45, marginBottom: 8 }}>
          Most brands are invisible because they post the same thing. Here&apos;s what actually works. 🎯
        </div>
        {/* Waveform */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-sage)', marginRight: 3 }}>♪</span>
          {[4,8,12,6,10,14,8,5,11,7,13,9,6,10].map((h, i) => (
            <div key={i} style={{ width: 2, height: h, background: i < 6 ? 'var(--skapa-sage)' : 'rgba(157,174,159,0.35)', borderRadius: 1, flexShrink: 0 }} />
          ))}
        </div>
      </div>
      {/* Right actions */}
      <div style={{ position: 'absolute', right: 8, top: '40%', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        {['♡','💬','↗'].map(icon => (
          <div key={icon} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <span style={{ fontSize: 14, filter: 'grayscale(1) brightness(2)' }}>{icon}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CalendarMockup() {
  const days = Array.from({ length: 31 }, (_, i) => i + 1)
  const posts: Record<number, string> = {
    2: 'var(--skapa-forest)', 4: '#b05a2f', 7: 'var(--skapa-forest)',
    9: '#6b7b84', 11: 'var(--skapa-forest)', 14: '#b05a2f',
    16: 'var(--skapa-forest)', 18: '#6b7b84', 21: 'var(--skapa-forest)',
    23: '#b05a2f', 25: 'var(--skapa-forest)', 28: 'var(--skapa-forest)', 30: '#6b7b84',
  }
  return (
    <div style={{ background: 'var(--skapa-bg)', borderRadius: 14, border: '1px solid var(--skapa-border)', padding: '14px 14px 10px', width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--skapa-forest)', letterSpacing: '-0.01em' }}>June · 20 posts</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {[['var(--skapa-forest)','Post'],['#b05a2f','Reel'],['#6b7b84','Carousel']].map(([c,l]) => (
            <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: c, flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-slate)' }}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '5px 3px' }}>
        {['M','T','W','T','F','S','S'].map(d => (
          <div key={d} style={{ fontFamily: 'var(--font-body)', fontSize: 8, color: 'var(--skapa-slate)', textAlign: 'center', paddingBottom: 3, fontWeight: 500 }}>{d}</div>
        ))}
        <div /> {/* offset for June starting on Sunday */}
        {days.map(d => (
          <div key={d} style={{ position: 'relative', aspectRatio: '1', borderRadius: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: posts[d] ? `${posts[d]}18` : 'transparent' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 8.5, color: posts[d] ? 'var(--skapa-fg)' : 'rgba(60,60,60,0.45)', fontWeight: posts[d] ? 600 : 400 }}>{d}</span>
            {posts[d] && <div style={{ width: 4, height: 4, borderRadius: '50%', background: posts[d], marginTop: 1 }} />}
          </div>
        ))}
      </div>
    </div>
  )
}

function CampaignMockup() {
  const platforms = [
    { name: 'Instagram', icon: '📸', color: 'var(--skapa-forest)' },
    { name: 'TikTok',    icon: '🎵', color: '#192c1c' },
    { name: 'LinkedIn',  icon: '💼', color: '#4a6b50' },
    { name: 'Facebook',  icon: '📣', color: '#3a5340' },
  ]
  return (
    <div style={{ background: 'var(--skapa-dark)', borderRadius: 14, border: '1px solid rgba(245,242,235,0.1)', padding: '16px', width: '100%' }}>
      <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--skapa-sage)', marginBottom: 10 }}>Campaign · Summer launch</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {platforms.map(p => (
          <div key={p.name} style={{ background: p.color, borderRadius: 10, padding: '10px 10px', border: '1px solid rgba(245,242,235,0.1)' }}>
            <div style={{ fontSize: 16, marginBottom: 4 }}>{p.icon}</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 10, color: 'rgba(245,242,235,0.85)', fontWeight: 600 }}>{p.name}</div>
            <div style={{ fontFamily: 'var(--font-body)', fontSize: 9, color: 'rgba(245,242,235,0.45)', marginTop: 2 }}>5 posts · 2 reels</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, fontFamily: 'var(--font-body)', fontSize: 10, color: 'rgba(157,174,159,0.7)', textAlign: 'center' }}>
        One brief · Every platform · Consistent thread
      </div>
    </div>
  )
}

// ── Section ───────────────────────────────────────────────────────────────────
const FORMATS = [
  {
    k: '01', name: 'Posts',
    platforms: 'Instagram · TikTok · LinkedIn',
    h: 'The backbone of every feed.',
    p: 'Single-image posts, written in your voice, matched to your visual identity. Captions, hashtags, timing — all handled. Consistently yours, every week.',
    mockup: PostMockup, span: 'post',
  },
  {
    k: '02', name: 'Carousels',
    platforms: 'Instagram · LinkedIn',
    h: 'Built to get saved and shared.',
    p: 'Multi-slide sequences that teach, tell stories, and build authority. Designed to reward the tap-through and keep your brand top-of-mind.',
    mockup: CarouselMockup, span: 'carousel',
  },
  {
    k: '03', name: 'Reels & Video',
    platforms: 'Instagram · TikTok',
    h: 'The format that drives reach.',
    p: 'Short-form video with AI scripting, voiceover and soundtrack. Hooks crafted to retain attention in the first 3 seconds — produced and published automatically.',
    mockup: ReelMockup, span: 'reel',
  },
  {
    k: '04', name: 'Campaigns',
    platforms: 'All platforms',
    h: 'Moments that build momentum.',
    p: 'Themed multi-platform pushes around launches, seasons and milestones. Every post in the campaign connects to a single creative thread.',
    mockup: CampaignMockup, span: 'campaign',
  },
  {
    k: '05', name: 'Content Calendar',
    platforms: 'Monthly overview',
    h: 'Your whole month, planned before day one.',
    p: 'A full calendar drafted in one pass — balanced across formats, platforms and pillars. You review the plan once, then approve posts as they arrive.',
    mockup: CalendarMockup, span: 'calendar',
  },
]

export default function ContentShowcase() {
  return (
    <section style={{ background: 'var(--skapa-bg)', padding: 'clamp(80px,12vh,140px) clamp(20px,5vw,60px)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        {/* Section header */}
        <div style={{ marginBottom: 'clamp(48px,6vh,76px)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 }}>
          <div>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>What we create</span>
            <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(38px,5.8vw,76px)', lineHeight: 0.95, letterSpacing: '-0.042em', color: 'var(--skapa-forest)', margin: '14px 0 0', maxWidth: '16ch' }}>
              Every month. A full feed.
            </h2>
          </div>
          <p style={{ fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--skapa-slate)', maxWidth: 380, lineHeight: 1.6 }}>
            Posts, carousels, reels, campaigns and a full content calendar — handled end-to-end, every single month.
          </p>
        </div>

        {/* Format cards grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 'clamp(14px,2vw,22px)' }} className="showcase-grid">
          {FORMATS.map((f, i) => {
            const MockupEl = f.mockup
            // Column spans: Post=7, Carousel=5, Reel=5, Campaign=7, Calendar (5 col, but full row when stacked)
            const colSpans: Record<string, string> = {
              post: '1 / span 7',
              carousel: '8 / span 5',
              reel: '1 / span 5',
              campaign: '6 / span 7',
              calendar: '1 / span 12',
            }
            const isDark = f.span === 'carousel' || f.span === 'campaign'
            return (
              <motion.div
                key={f.k}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.7, ease: EASE, delay: i * 0.08 }}
                style={{
                  gridColumn: colSpans[f.span],
                  background: isDark ? 'var(--skapa-dark)' : '#fff',
                  border: `1px solid ${isDark ? 'rgba(245,242,235,0.07)' : 'var(--skapa-border)'}`,
                  borderRadius: 22,
                  padding: 'clamp(24px,3vw,36px)',
                  display: 'flex',
                  flexDirection: f.span === 'calendar' ? 'row' : 'column',
                  gap: f.span === 'calendar' ? 'clamp(28px,4vw,60px)' : 'clamp(20px,2.5vh,32px)',
                  alignItems: f.span === 'calendar' ? 'center' : 'flex-start',
                }}
              >
                {/* Card text */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: isDark ? 'rgba(157,174,159,0.6)' : 'var(--skapa-slate)', letterSpacing: '0.08em' }}>{f.k}</span>
                    <span style={{ width: 1, height: 14, background: isDark ? 'rgba(245,242,235,0.15)' : 'var(--skapa-border)' }} />
                    <span style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: isDark ? 'rgba(157,174,159,0.7)' : 'var(--skapa-slate)', letterSpacing: '0.04em' }}>{f.platforms}</span>
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(18px,1.8vw,28px)', letterSpacing: '-0.025em', lineHeight: 1.1, color: isDark ? 'var(--skapa-bg)' : 'var(--skapa-forest)', margin: '0 0 10px' }}>{f.name}</h3>
                  <p style={{ fontFamily: 'var(--font-body)', fontSize: 'clamp(13px,1.2vw,15px)', lineHeight: 1.65, color: isDark ? 'rgba(245,242,235,0.56)' : 'var(--skapa-fg)', margin: 0 }}>{f.p}</p>
                </div>

                {/* Card mockup */}
                <div style={{ flexShrink: 0, width: f.span === 'post' ? 'min(55%, 240px)' : f.span === 'reel' ? 'min(40%, 120px)' : f.span === 'calendar' ? 'min(60%, 380px)' : '100%', alignSelf: 'center' }}>
                  <MockupEl />
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
