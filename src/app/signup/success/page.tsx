'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams }               from 'next/navigation'
import Wordmark                          from '../../_components/brand/Wordmark'

const TIER_DETAIL: Record<string, string> = {
  starter: '8 posts + up to 10 stories per month · 1 platform',
  growth:  '20 posts + up to 15 stories per month · 2 platforms · reels',
  pro:     '40 posts + up to 20 stories per month · every platform · full video',
}

type SessionData = {
  email:       string
  name:        string
  company:     string
  tier:        string
  displayName: string
  clientId:    string | null
}

function SuccessContent() {
  const params    = useSearchParams()
  const sessionId = params.get('session_id')
  const tierParam = params.get('tier') || 'starter'

  const [session, setSession] = useState<SessionData | null>(null)
  const [loading, setLoading] = useState(!!sessionId)

  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'

  useEffect(() => {
    if (!sessionId) return
    fetch(`/api/stripe/session-status?session_id=${sessionId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data && !data.error) setSession(data) })
      .catch(() => null)
      .finally(() => setLoading(false))
  }, [sessionId])

  const tier        = session?.tier || tierParam
  const displayName = session?.displayName || ''
  const email       = session?.email || ''
  const tierDesc    = TIER_DETAIL[tier] || ''

  return (
    <div style={{
      background:   'var(--skapa-bg)',
      minHeight:    '100vh',
      display:      'flex',
      flexDirection: 'column',
      alignItems:   'center',
      justifyContent: 'center',
      padding:      '40px 24px',
      fontFamily:   'var(--font-body)',
      color:        'var(--skapa-fg)',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 560 }}>

        {/* Logo */}
        <div style={{ marginBottom: 44, display: 'flex', justifyContent: 'center' }}>
          <Wordmark size={30} />
        </div>

        {/* Check */}
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          border: '2px solid var(--skapa-forest)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 28px', color: 'var(--skapa-forest)', fontSize: 28,
        }}>✓</div>

        {/* Headline — personalised when session loads */}
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(32px,6vw,52px)', fontWeight: 600, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', marginBottom: 12 }}>
          {loading ? "You're in." : displayName ? `Welcome, ${displayName}.` : "You're in."}
        </h1>

        {/* Tier + email confirmation */}
        {!loading && (
          <div style={{ marginBottom: 32 }}>
            <p style={{ fontSize: 15, color: 'var(--skapa-bark)', margin: '0 0 6px' }}>
              <strong style={{ color: 'var(--skapa-forest)', textTransform: 'capitalize' }}>{tier}</strong> plan confirmed.
            </p>
            {tierDesc && <p style={{ fontSize: 13.5, color: 'var(--skapa-slate)', margin: '0 0 6px' }}>{tierDesc}</p>}
            {email && (
              <p style={{ fontSize: 13.5, color: 'var(--skapa-slate)', margin: 0 }}>
                Account invitation sent to <strong style={{ color: 'var(--skapa-bark)' }}>{email}</strong>.
              </p>
            )}
          </div>
        )}

        {/* Primary CTA */}
        <a
          href="/portal"
          style={{
            display: 'inline-block', marginBottom: 14,
            background: 'var(--skapa-forest)', color: 'var(--skapa-bg)',
            padding: '15px 36px', borderRadius: 100,
            fontSize: 15, fontWeight: 500, textDecoration: 'none',
            boxShadow: '0 8px 24px rgba(45,69,48,0.22)',
          }}
        >
          Access your portal →
        </a>

        <p style={{ fontSize: 13, color: 'var(--skapa-slate)', marginBottom: 36, lineHeight: 1.6 }}>
          Use the button above or the invitation link in your email.
          {!email && ' Check your inbox — we\'ve sent account setup instructions.'}
        </p>

        {/* Steps */}
        <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 18, padding: '26px 30px', textAlign: 'left', marginBottom: 32 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 20, fontWeight: 500 }}>What happens next</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { n: '1', title: 'Set up your account', body: 'Click the portal link above (or the invitation in your email) to set your password and enter your dashboard.' },
              { n: '2', title: 'Tell us about your brand', body: 'Complete the brand profile inside the portal — voice, aesthetics, audience. The more detail, the better the content.' },
              { n: '3', title: 'Your first content calendar', body: `We'll build your first month's plan and send it for your approval within a few days.` },
            ].map(step => (
              <div key={step.n} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{ flexShrink: 0, width: 26, height: 26, borderRadius: '50%', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{step.n}</div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--skapa-fg)', marginBottom: 3 }}>{step.title}</div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--skapa-bark)' }}>{step.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--skapa-slate)' }}>
          Questions?{' '}
          <a href={`mailto:${contact}`} style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: 3 }}>{contact}</a>
        </p>
      </div>
    </div>
  )
}

export default function SignupSuccessPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--skapa-bg)' }}>
        <Wordmark size={30} />
      </div>
    }>
      <SuccessContent />
    </Suspense>
  )
}
