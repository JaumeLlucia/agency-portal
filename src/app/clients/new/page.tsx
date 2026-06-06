'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const INDUSTRIES = [
  'Restaurant & Food',
  'Health & Wellness',
  'Legal',
  'Real Estate',
  'Retail',
  'Beauty & Aesthetics',
  'Fitness',
  'Education',
  'Technology',
  'Finance',
  'Construction',
  'Other',
]

export default function NewClientPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    industry: '',
    tier: '',
    email: '',
  })

  function sanitize(value: string) {
    return value.trim().slice(0, 500)
  }

  function handleChange(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: sanitize(value) }))
  }

async function handleSubmit() {
  setError('')
  if (!form.name) return setError('Client name is required.')
  if (!form.tier) return setError('Please select a tier.')

  setLoading(true)

  const res = await fetch('/api/clients/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(form),
  })

  const data = await res.json()

  if (!res.ok) {
    setError(data.error || 'Something went wrong.')
    setLoading(false)
    return
  }

  router.push('/dashboard')
}

  const fieldStyle = {
    width: '100%',
    padding: '12px',
    background: '#F5F2EB',
    border: '1px solid #CEC8B5',
    borderRadius: '8px',
    color: '#3C3C3C',
    fontSize: '14px',
    boxSizing: 'border-box' as const,
    outline: 'none',
  }

  const labelStyle = {
    fontSize: '11px',
    letterSpacing: '2px',
    color: '#6B7B84',
    textTransform: 'uppercase' as const,
    marginBottom: '8px',
    display: 'block',
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C' }}>

      {/* Top bar */}
      <div style={{
        borderBottom: '1px solid #CEC8B5',
        padding: '20px 40px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
      }}>
        <a href="/dashboard" style={{ color: '#6B7B84', fontSize: '14px', textDecoration: 'none' }}>
          ← Dashboard
        </a>
        <span style={{ color: '#CEC8B5' }}>/</span>
        <span style={{ fontSize: '14px', color: '#3C3C3C' }}>New client</span>
      </div>

      <div style={{ maxWidth: '560px', margin: '48px auto', padding: '0 24px' }}>
        <h1 style={{ fontSize: '24px', fontWeight: '400', marginBottom: '8px' }}>Add client</h1>
        <p style={{ color: '#6B7B84', fontSize: '14px', marginBottom: '40px' }}>
          You can fill in the full brand profile after creating the client.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

          {/* Name */}
          <div>
            <label style={labelStyle}>Business name *</label>
            <input
              type="text"
              value={form.name}
              onChange={e => handleChange('name', e.target.value)}
              placeholder="e.g. La Bicicleta Café"
              maxLength={200}
              style={fieldStyle}
            />
          </div>

          {/* Industry */}
          <div>
            <label style={labelStyle}>Industry</label>
            <select
              value={form.industry}
              onChange={e => handleChange('industry', e.target.value)}
              style={{ ...fieldStyle, cursor: 'pointer' }}
            >
              <option value="">Select industry</option>
              {INDUSTRIES.map(i => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>

          {/* Tier */}
          <div>
            <label style={labelStyle}>Tier *</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {[
                { id: 'starter', price: '€299/mo', color: '#2D4530' },
                { id: 'growth', price: '€599/mo', color: '#6B7B84' },
                { id: 'pro', price: '€999/mo', color: '#5E4B3B' },
              ].map(tier => (
                <button
                  key={tier.id}
                  onClick={() => handleChange('tier', tier.id)}
                  style={{
                    padding: '16px',
                    background: form.tier === tier.id ? `${tier.color}22` : '#F5F2EB',
                    border: `1px solid ${form.tier === tier.id ? tier.color : '#CEC8B5'}`,
                    borderRadius: '8px',
                    cursor: 'pointer',
                    textAlign: 'center' as const,
                  }}
                >
                  <div style={{
                    fontSize: '13px',
                    fontWeight: '600',
                    color: form.tier === tier.id ? tier.color : '#5E4B3B',
                    textTransform: 'capitalize',
                    marginBottom: '4px',
                  }}>
                    {tier.id}
                  </div>
                  <div style={{ fontSize: '11px', color: '#6B7B84' }}>{tier.price}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Client email (optional) */}
          <div>
            <label style={labelStyle}>Client email <span style={{ color: '#6B7B84' }}>(optional)</span></label>
            <input
              type="email"
              value={form.email}
              onChange={e => handleChange('email', e.target.value)}
              placeholder="client@theirbusiness.com"
              maxLength={200}
              style={fieldStyle}
            />
            <div style={{ fontSize: '11px', color: '#6B7B84', marginTop: '6px' }}>
              If provided, they'll receive a magic link to access their portal.
            </div>
          </div>

          {error && (
            <div style={{
              padding: '12px 16px',
              background: '#9b3b2f11',
              border: '1px solid #9b3b2f33',
              borderRadius: '8px',
              color: '#9b3b2f',
              fontSize: '13px',
            }}>
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              padding: '14px',
              background: '#3C3C3C',
              color: '#F5F2EB',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.5 : 1,
            }}
          >
            {loading ? 'Creating...' : 'Create client'}
          </button>

        </div>
      </div>
    </div>
  )
}