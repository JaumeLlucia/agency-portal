'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import Wordmark from '../../_components/brand/Wordmark'

const TIER_LABELS: Record<string, string> = {
  starter: 'Starter',
  growth:  'Growth',
  pro:     'Pro',
}

const TIER_DETAIL: Record<string, string> = {
  starter: '8 posts + up to 10 stories per month on 1 platform.',
  growth:  '20 posts + up to 15 stories per month on 2 platforms, including reels.',
  pro:     '40 posts + up to 20 stories per month on every platform, full reels and video coverage.',
}

function SuccessContent() {
  const params   = useSearchParams()
  const tier     = params.get('tier') || 'starter'
  const tierName = TIER_LABELS[tier] || 'your plan'
  const tierDesc = TIER_DETAIL[tier] || ''
  const contact  = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'

  return (
    <div style={{
      background: 'var(--skapa-bg)', minHeight: '100vh',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', fontFamily: 'var(--font-body)', color: 'var(--skapa-fg)',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 560 }}>
        {/* Logo */}
        <div style={{ marginBottom: 48, display: 'flex', justifyContent: 'center' }}>
          <Wordmark size={30} />
        </div>

        {/* Check */}
        <div style={{
          width: 64, height: 64, borderRadius: '50%', border: '2px solid var(--skapa-forest)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 32px', color: 'var(--skapa-forest)', fontSize: 28,
        }}>✓</div>

        {/* Headline */}
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(36px,6vw,56px)', fontWeight: 600, letterSpacing: '-0.035em', color: 'var(--skapa-forest)', marginBottom: 14 }}>
          You&apos;re in.
        </h1>

        {/* Tier confirmation */}
        <p style={{ fontSize: 15, color: 'var(--skapa-bark)', marginBottom: 8 }}>
          <strong style={{ color: 'var(--skapa-forest)' }}>{tierName} plan</strong> confirmed.
        </p>
        {tierDesc && (
          <p style={{ fontSize: 14, color: 'var(--skapa-slate)', marginBottom: 36, lineHeight: 1.6 }}>
            {tierDesc}
          </p>
        )}

        {/* Primary CTA */}
        <a
          href="/portal"
          style={{
            display: 'inline-block', marginBottom: 16,
            background: 'var(--skapa-forest)', color: 'var(--skapa-bg)',
            padding: '15px 36px', borderRadius: 100,
            fontSize: 15, fontWeight: 500, textDecoration: 'none',
            boxShadow: '0 8px 24px rgba(45,69,48,0.22)',
          }}
        >
          Access your portal →
        </a>

        <p style={{ fontSize: 13, color: 'var(--skapa-slate)', marginBottom: 40, lineHeight: 1.6 }}>
          We&apos;ve sent a Skapa account invitation to your email. Click the link there to set your
          password — or use the button above to sign in directly.
        </p>

        {/* Steps */}
        <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 18, padding: '28px 32px', textAlign: 'left', marginBottom: 36 }}>
          <div style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 22, fontWeight: 500 }}>What happens next</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {[
              { n: '1', title: 'Set up your account', body: 'Click the invitation link in your email — or go straight to your portal above.' },
              { n: '2', title: 'Tell us about your brand', body: 'Complete a quick brand profile inside the portal. The more you tell us, the better the content.' },
              { n: '3', title: 'Your first content calendar', body: `We'll build your first month's plan and share it for approval within a few days.` },
            ].map(step => (
              <div key={step.n} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: '50%', background: 'var(--skapa-forest)', color: 'var(--skapa-bg)', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{step.n}</div>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--skapa-fg)', marginBottom: 3 }}>{step.title}</div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--skapa-bark)' }}>{step.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--skapa-slate)' }}>
          Questions?{' '}
          <a href={`mailto:${contact}`} style={{ color: 'var(--skapa-forest)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
            {contact}
          </a>
        </p>
      </div>
    </div>
  )
}

// useSearchParams requires a Suspense boundary in Next.js App Router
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
