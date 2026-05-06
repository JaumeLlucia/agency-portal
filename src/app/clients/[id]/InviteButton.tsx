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
      <div style={{ fontSize: '10px', color: '#444', letterSpacing: '1px', textTransform: 'uppercase' as const }}>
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
            background: '#111',
            border: '1px solid #2a2a2a',
            borderRadius: '6px',
            color: '#f0ede6',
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
            background: '#1a1a2a',
            border: '1px solid #2a3a4a',
            borderRadius: '6px',
            color: '#8AA8D4',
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
          color: message.type === 'success' ? '#8DB4A0' : '#e87461',
        }}>
          {message.text}
        </div>
      )}
    </div>
  )
}
