'use client'

import { useState } from 'react'

const PLANS = [
  {
    tier: 'starter',
    name: 'Starter',
    price: 299,
    posts: 10,
    platforms: ['Instagram'],
    formats: ['Posts', 'Stories', 'Carousels'],
    description: 'For businesses taking their first step into consistent social media.',
  },
  {
    tier: 'growth',
    name: 'Growth',
    price: 599,
    posts: 25,
    platforms: ['Instagram', '+ 1 platform'],
    formats: ['Posts', 'Stories', 'Carousels', 'Reels'],
    description: 'For brands ready to scale across multiple platforms with video content.',
    featured: true,
  },
  {
    tier: 'pro',
    name: 'Pro',
    price: 999,
    posts: 50,
    platforms: ['All platforms'],
    formats: ['Everything in Growth', 'Priority support'],
    description: 'For businesses that want full social media coverage without compromise.',
  },
]

export function PricingSection() {
  const [loading, setLoading] = useState<string | null>(null)

  async function startCheckout(tier: string) {
    setLoading(tier)
    try {
      const res = await fetch('/api/stripe/checkout-public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier }),
      })
      const data = await res.json()
      if (data.url) {
        window.location.href = data.url
      } else {
        alert('Something went wrong. Please try again.')
      }
    } catch {
      alert('Something went wrong. Please try again.')
    } finally {
      setLoading(null)
    }
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(3, 1fr)',
      gap: '24px',
    }}>
      {PLANS.map(plan => (
        <div
          key={plan.tier}
          style={{
            background: plan.featured ? '#1C1C1A' : '#FFFFFF',
            border: `1px solid ${plan.featured ? '#C05535' : '#D8D4CC'}`,
            borderRadius: '16px',
            padding: '36px 32px',
            display: 'flex',
            flexDirection: 'column',
            gap: '0',
            position: 'relative' as const,
          }}
        >
          {plan.featured && (
            <div style={{
              position: 'absolute' as const,
              top: '-1px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#C05535',
              color: '#FFFFFF',
              fontSize: '10px',
              fontWeight: '600',
              letterSpacing: '2px',
              textTransform: 'uppercase',
              padding: '4px 16px',
              borderRadius: '0 0 8px 8px',
            }}>
              Most popular
            </div>
          )}

          <div style={{
            fontSize: '11px',
            letterSpacing: '2px',
            textTransform: 'uppercase',
            color: plan.featured ? '#C05535' : '#8A8580',
            marginBottom: '12px',
          }}>
            {plan.name}
          </div>

          <div style={{ marginBottom: '6px', display: 'flex', alignItems: 'baseline', gap: '4px' }}>
            <span style={{
              fontFamily: 'Georgia, serif',
              fontSize: '48px',
              fontWeight: '400',
              color: plan.featured ? '#F8F5EF' : '#1C1C1A',
              lineHeight: '1',
            }}>
              €{plan.price}
            </span>
            <span style={{ fontSize: '14px', color: plan.featured ? '#8A8580' : '#8A8580' }}>/mo</span>
          </div>

          <p style={{
            fontSize: '13px',
            lineHeight: '1.6',
            color: plan.featured ? '#9A9690' : '#8A8580',
            marginBottom: '28px',
          }}>
            {plan.description}
          </p>

          <div style={{ borderTop: `1px solid ${plan.featured ? '#2A2A28' : '#EFECE6'}`, paddingTop: '24px', marginBottom: '28px' }}>
            <div style={{
              fontSize: '13px',
              color: plan.featured ? '#F8F5EF' : '#1C1C1A',
              fontWeight: '500',
              marginBottom: '14px',
            }}>
              {plan.posts} posts per month
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {plan.formats.map(f => (
                <div key={f} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: plan.featured ? '#B0ACA6' : '#5A5855' }}>
                  <span style={{ color: plan.featured ? '#C05535' : '#5A7B52', fontSize: '11px' }}>✓</span>
                  {f}
                </div>
              ))}
              {plan.platforms.map(p => (
                <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: plan.featured ? '#B0ACA6' : '#5A5855' }}>
                  <span style={{ color: plan.featured ? '#C05535' : '#5A7B52', fontSize: '11px' }}>✓</span>
                  {p}
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => startCheckout(plan.tier)}
            disabled={loading !== null}
            style={{
              marginTop: 'auto',
              padding: '14px 24px',
              background: plan.featured ? '#C05535' : '#1C1C1A',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '10px',
              fontSize: '14px',
              fontWeight: '500',
              cursor: loading !== null ? 'wait' : 'pointer',
              opacity: loading !== null && loading !== plan.tier ? 0.6 : 1,
              transition: 'opacity 0.15s',
            }}
          >
            {loading === plan.tier ? 'Opening checkout…' : `Start ${plan.name} →`}
          </button>
        </div>
      ))}
    </div>
  )
}
