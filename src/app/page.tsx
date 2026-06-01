import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { PricingSection } from './_components/PricingSection'

// Skapa — AI Content Agency
// Design: warm editorial, Georgia headings, terracotta accent

const S = {
  bg:        '#F8F5EF',
  bgAlt:     '#EFECE6',
  bgDark:    '#1C1C1A',
  fg:        '#1C1C1A',
  fgMuted:   '#5A5855',
  fgSubtle:  '#8A8580',
  accent:    '#C05535',
  accentDim: '#C0553520',
  sage:      '#5A7B52',
  border:    '#D8D4CC',
  white:     '#FFFFFF',
} as const

export default async function LandingPage() {
  const { userId } = await auth()

  if (userId) {
    const user = await currentUser()
    const email = user?.emailAddresses[0]?.emailAddress
    if (email) {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )
      const { data: client } = await supabase
        .from('clients').select('id').eq('email', email).single()
      if (client) redirect('/portal')
    }
    redirect('/dashboard')
  }

  return (
    <div style={{ background: S.bg, color: S.fg, fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", minHeight: '100vh' }}>

      {/* ── Nav ─────────────────────────────────────────────────────────────── */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: `${S.bg}ee`, backdropFilter: 'blur(8px)',
        borderBottom: `1px solid ${S.border}`,
        padding: '0 40px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        height: '60px',
      }}>
        <span style={{ fontFamily: 'Georgia, serif', fontSize: '22px', color: S.accent, letterSpacing: '-0.3px' }}>
          Skapa
        </span>
        <div style={{ display: 'flex', gap: '32px', alignItems: 'center' }}>
          <a href="#how-it-works" style={{ fontSize: '14px', color: S.fgSubtle, textDecoration: 'none' }}>How it works</a>
          <a href="#pricing" style={{ fontSize: '14px', color: S.fgSubtle, textDecoration: 'none' }}>Pricing</a>
          <a href="/login" style={{
            fontSize: '14px', color: S.fg, textDecoration: 'none',
            padding: '8px 18px', border: `1px solid ${S.border}`,
            borderRadius: '8px',
          }}>
            Log in
          </a>
        </div>
      </nav>

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(60px, 10vw, 120px) 40px clamp(60px, 8vw, 100px)', maxWidth: '1200px', margin: '0 auto' }}>
        <div style={{ maxWidth: '720px' }}>
          <div style={{
            display: 'inline-block',
            fontSize: '11px', letterSpacing: '3px', textTransform: 'uppercase',
            color: S.accent, marginBottom: '32px',
            padding: '5px 14px', border: `1px solid ${S.accent}44`,
            borderRadius: '20px',
          }}>
            AI Content Agency
          </div>

          <h1 style={{
            fontFamily: 'Georgia, serif',
            fontSize: 'clamp(48px, 7vw, 80px)',
            fontWeight: '400', lineHeight: '1.05',
            color: S.fg, marginBottom: '28px',
            letterSpacing: '-2px',
          }}>
            Your content,<br />
            <span style={{ color: S.accent }}>made.</span>
          </h1>

          <p style={{
            fontSize: 'clamp(16px, 2vw, 18px)', lineHeight: '1.7',
            color: S.fgMuted, marginBottom: '44px', maxWidth: '560px',
          }}>
            We build a complete content engine around your brand — AI-generated posts,
            images, and videos, reviewed and published daily. You approve. We handle the rest.
          </p>

          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <a href="#pricing" style={{
              display: 'inline-block', padding: '15px 32px',
              background: S.fg, color: S.bg,
              borderRadius: '10px', textDecoration: 'none',
              fontSize: '15px', fontWeight: '500',
            }}>
              See our plans →
            </a>
            <a href="#how-it-works" style={{
              display: 'inline-block', padding: '15px 32px',
              border: `1px solid ${S.border}`, color: S.fg,
              borderRadius: '10px', textDecoration: 'none',
              fontSize: '15px',
            }}>
              How it works
            </a>
          </div>
        </div>

        {/* Decorative metric strip */}
        <div style={{
          marginTop: '80px', paddingTop: '40px',
          borderTop: `1px solid ${S.border}`,
          display: 'flex', gap: '48px', flexWrap: 'wrap',
        }}>
          {[
            { value: 'Daily', label: 'Content creation' },
            { value: '3', label: 'Platforms supported' },
            { value: '100%', label: 'Human-reviewed' },
            { value: '€299', label: 'Starting price' },
          ].map(m => (
            <div key={m.label}>
              <div style={{ fontFamily: 'Georgia, serif', fontSize: '28px', color: S.fg, marginBottom: '4px' }}>{m.value}</div>
              <div style={{ fontSize: '13px', color: S.fgSubtle }}>{m.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────────────────────────── */}
      <section id="how-it-works" style={{ background: S.bgAlt, padding: 'clamp(60px, 8vw, 100px) 40px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '48px', marginBottom: '64px' }}>
            <div>
              <div style={{ fontSize: '11px', letterSpacing: '3px', color: S.fgSubtle, textTransform: 'uppercase', marginBottom: '16px' }}>
                The process
              </div>
              <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 'clamp(30px, 4vw, 44px)', fontWeight: '400', color: S.fg, letterSpacing: '-1px', margin: 0 }}>
                How Skapa works
              </h2>
            </div>
            <p style={{ fontSize: '15px', lineHeight: '1.7', color: S.fgMuted, maxWidth: '400px' }}>
              From the first conversation to your first published post — usually within days, not weeks.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '48px' }}>
            {[
              {
                n: '01',
                title: 'We learn your brand',
                body: 'Share a brief, your website, and any visual assets. Our system builds a complete profile of your voice, style, audience, and goals — and keeps refining it over time.',
              },
              {
                n: '02',
                title: 'Content is created',
                body: 'Each month, a full content calendar is planned and generated — posts, captions, images, carousels, and reels — each piece tailored to your brand and platform.',
              },
              {
                n: '03',
                title: 'You review, we publish',
                body: 'Approve topics and finished pieces from your portal. Suggest changes in plain language. Once approved, content goes live automatically on the right schedule.',
              },
            ].map(step => (
              <div key={step.n}>
                <div style={{
                  fontFamily: 'Georgia, serif', fontSize: '56px',
                  color: S.border, marginBottom: '24px', lineHeight: '1', userSelect: 'none',
                }}>
                  {step.n}
                </div>
                <h3 style={{
                  fontFamily: 'Georgia, serif', fontSize: '22px',
                  fontWeight: '400', marginBottom: '14px', color: S.fg,
                }}>
                  {step.title}
                </h3>
                <p style={{ fontSize: '15px', lineHeight: '1.7', color: S.fgMuted, margin: 0 }}>
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── What's included ───────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(60px, 8vw, 100px) 40px', maxWidth: '1200px', margin: '0 auto' }}>
        <div style={{ marginBottom: '48px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '3px', color: S.fgSubtle, textTransform: 'uppercase', marginBottom: '16px' }}>
            What&apos;s included
          </div>
          <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: '400', color: S.fg, letterSpacing: '-1px', margin: 0 }}>
            Everything your brand needs to stay present
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          {[
            { title: 'Monthly content calendars', body: 'A complete plan of what gets published, when, and on which platform — built around your campaigns and goals.' },
            { title: 'AI captions & hashtags', body: 'Platform-specific copy written in your exact brand voice, refined by a human before you ever see it.' },
            { title: 'Branded images', body: 'Visuals generated from your style guide — colors, mood, photography style — consistent across every post.' },
            { title: 'Carousels & reels', body: 'Multi-slide educational content and short-form video that performs on Instagram, TikTok, and LinkedIn.' },
            { title: 'Automatic publishing', body: 'Approved content posts itself on the right schedule. No manual uploads, no forgotten posts.' },
            { title: 'Brand learning', body: 'The more content you approve, the better the system gets. Your brand profile refines automatically.' },
          ].map(f => (
            <div key={f.title} style={{
              padding: '28px', background: S.white,
              borderRadius: '12px', border: `1px solid ${S.border}`,
            }}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: S.accent, marginBottom: '18px' }} />
              <div style={{ fontSize: '14px', fontWeight: '600', color: S.fg, marginBottom: '10px' }}>
                {f.title}
              </div>
              <div style={{ fontSize: '13px', lineHeight: '1.65', color: S.fgSubtle }}>
                {f.body}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Pricing ───────────────────────────────────────────────────────────── */}
      <section id="pricing" style={{ background: S.bgAlt, padding: 'clamp(60px, 8vw, 100px) 40px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <div style={{ marginBottom: '56px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '3px', color: S.fgSubtle, textTransform: 'uppercase', marginBottom: '16px' }}>
              Pricing
            </div>
            <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: '400', color: S.fg, letterSpacing: '-1px', margin: '0 0 16px' }}>
              Simple, transparent pricing.
            </h2>
            <p style={{ fontSize: '15px', color: S.fgSubtle, margin: 0 }}>
              No setup fees. No long-term contracts. Cancel anytime.
            </p>
          </div>

          <PricingSection />

          <p style={{ textAlign: 'center', fontSize: '13px', color: S.fgSubtle, marginTop: '32px' }}>
            Prefer to meet in person first?{' '}
            <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'}`}
              style={{ color: S.accent, textDecoration: 'none' }}>
              Get in touch →
            </a>
          </p>
        </div>
      </section>

      {/* ── The Skapa way ─────────────────────────────────────────────────────── */}
      <section style={{ background: S.bgDark, padding: 'clamp(60px, 8vw, 100px) 40px', color: S.white }}>
        <div style={{
          maxWidth: '1200px', margin: '0 auto',
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '80px', alignItems: 'center',
        }}>
          <div>
            <div style={{ fontSize: '11px', letterSpacing: '3px', color: S.accent, textTransform: 'uppercase', marginBottom: '24px' }}>
              The Skapa way
            </div>
            <h2 style={{
              fontFamily: 'Georgia, serif', fontSize: 'clamp(28px, 4vw, 40px)',
              fontWeight: '400', lineHeight: '1.2', letterSpacing: '-1px',
              marginBottom: '28px',
            }}>
              Agency quality.<br />
              Without the agency.
            </h2>
            <p style={{ fontSize: '15px', lineHeight: '1.75', color: '#B0ACA6', marginBottom: '20px' }}>
              A traditional content agency charges €3,000–5,000/month for the same output.
              Skapa delivers agency-quality content starting at €299 — with a dedicated human
              operator reviewing every single piece.
            </p>
            <p style={{ fontSize: '15px', lineHeight: '1.75', color: '#B0ACA6' }}>
              The AI creates. The operator refines. You approve what goes live.
              That is the entire model — no shortcuts, no hidden fees, no surprise invoices.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { label: 'Traditional agency', price: '€3,000–5,000 / mo', dim: true },
              { label: 'In-house social hire', price: '€2,500–4,000 / mo', dim: true },
              { label: 'Skapa Pro', price: '€999 / mo', dim: false },
            ].map((row, i) => (
              <div key={row.label} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '18px 22px',
                background: i === 2 ? S.accent : '#2A2A28',
                borderRadius: '10px',
              }}>
                <span style={{ fontSize: '14px', color: i === 2 ? '#FFFFFF' : '#9A9690' }}>
                  {row.label}
                </span>
                <span style={{
                  fontFamily: 'Georgia, serif', fontSize: '17px',
                  color: i === 2 ? '#FFFFFF' : '#5A5855',
                  fontStyle: i < 2 ? 'italic' : 'normal',
                }}>
                  {row.price}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────────────────────────── */}
      <footer style={{
        padding: '32px 40px',
        borderTop: `1px solid ${S.border}`,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: '16px',
      }}>
        <span style={{ fontFamily: 'Georgia, serif', fontSize: '20px', color: S.accent }}>
          Skapa
        </span>
        <div style={{ display: 'flex', gap: '32px', alignItems: 'center' }}>
          <span style={{ fontSize: '13px', color: S.fgSubtle }}>© 2026 Skapa</span>
          <a href="#pricing" style={{ fontSize: '13px', color: S.fgSubtle, textDecoration: 'none' }}>Pricing</a>
          <a href="/login" style={{ fontSize: '13px', color: S.fgSubtle, textDecoration: 'none' }}>Log in</a>
        </div>
      </footer>

    </div>
  )
}
