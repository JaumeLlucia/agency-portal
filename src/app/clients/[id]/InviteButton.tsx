'use client'

import { useState } from 'react'

export default function InviteButton({
  clientId,
  defaultEmail = '',
}: {
  clientId: string
  defaultEmail?: string
}) {
  const [email, setEmail] = useState(defaultEmail)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const isValid = emailRegex.test(email.trim())

  async function handleInvite() {
    if (!isValid) return
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch('/api/clients/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), clientId }),
      })
      if (res.ok) {
        setMessage({ type: 'success', text: `Invitation sent to ${email.trim()} ✓` })
      } else {
        const data = await res.json()
        setMessage({ type: 'error', text: data.error || 'Failed to send invitation' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Error sending invitation' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '6px', marginBottom: '16px' }}>
      <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', textTransform: 'uppercase' as const }}>
        Send portal invite
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <input
          type="email"
          value={email}
          onChange={e => { setEmail(e.target.value); setMessage(null) }}
          placeholder="email@example.com"
          style={{
            flex: 1,
            padding: '7px 10px',
            background: '#F5F2EB',
            border: '1px solid #CEC8B5',
            borderRadius: '6px',
            color: '#3C3C3C',
            fontSize: '12px',
            outline: 'none',
            fontFamily: 'system-ui, sans-serif',
          }}
        />
        <button
          onClick={handleInvite}
          disabled={loading || !isValid}
          style={{
            padding: '7px 12px',
            background: '#E1DBC9',
            border: '1px solid #E1DBC9',
            borderRadius: '6px',
            color: '#6B7B84',
            fontSize: '12px',
            cursor: loading || !isValid ? 'default' : 'pointer',
            opacity: loading || !isValid ? 0.5 : 1,
            whiteSpace: 'nowrap' as const,
          }}
        >
          {loading ? 'Sending…' : 'Send'}
        </button>
      </div>
      {message && (
        <div style={{
          fontSize: '11px',
          color: message.type === 'success' ? '#2D4530' : '#9b3b2f',
        }}>
          {message.text}
        </div>
      )}
    </div>
  )
}
