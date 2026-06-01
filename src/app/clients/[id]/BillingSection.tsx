'use client'

import { useState } from 'react'

type Props = {
  clientId: string
  tier: string
  subscriptionStatus: string | null
  hasStripeCustomer: boolean
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active:   { label: 'Active',    color: '#8DB4A0' },
  trialing: { label: 'Trial',     color: '#C4956A' },
  past_due: { label: 'Past due',  color: '#e87461' },
  cancelled:{ label: 'Cancelled', color: '#555' },
  unpaid:   { label: 'Unpaid',    color: '#e87461' },
}

export default function BillingSection({ clientId, tier, subscriptionStatus, hasStripeCustomer }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const status = subscriptionStatus ? STATUS_LABELS[subscriptionStatus] : null
  const isActive = subscriptionStatus === 'active' || subscriptionStatus === 'trialing'

  async function openCheckout() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, tier }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Checkout failed'); return }
      if (data.url) window.location.href = data.url
    } finally {
      setLoading(false)
    }
  }

  async function openPortal() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Portal failed'); return }
      if (data.url) window.open(data.url, '_blank')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ marginBottom: '16px' }}>
      <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' as const, marginBottom: '8px' }}>
        Billing
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
        {status ? (
          <span style={{ fontSize: '11px', color: status.color }}>
            {status.label}
          </span>
        ) : (
          <span style={{ fontSize: '11px', color: '#333' }}>No subscription</span>
        )}
        {isActive && hasStripeCustomer ? (
          <button
            onClick={openPortal}
            disabled={loading}
            style={{
              padding: '5px 10px', background: '#111',
              border: '1px solid #2a2a2a', borderRadius: '5px',
              color: '#666', fontSize: '11px', cursor: 'pointer',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? '…' : 'Manage billing →'}
          </button>
        ) : (
          <button
            onClick={openCheckout}
            disabled={loading}
            style={{
              padding: '5px 10px', background: '#1a2e20',
              border: '1px solid #8DB4A044', borderRadius: '5px',
              color: '#8DB4A0', fontSize: '11px', cursor: 'pointer',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? '…' : 'Subscribe →'}
          </button>
        )}
      </div>

      {error && <div style={{ fontSize: '11px', color: '#e87461', marginTop: '4px' }}>{error}</div>}
    </div>
  )
}
