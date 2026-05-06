'use client'

import { useState } from 'react'

export default function InviteButton({ email, clientId }: { email: string; clientId: string }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  async function handleInvite() {
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch('/api/clients/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, clientId }),
      })
      if (res.ok) {
        setMessage({ type: 'success', text: 'Invitation sent ✓' })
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
    <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '8px' }}>
      <button
        onClick={handleInvite}
        disabled={loading}
        style={{
          width: '100%',
          padding: '8px',
          background: '#1a1a2a',
          border: '1px solid #2a3a4a',
          borderRadius: '6px',
          color: '#8AA8D4',
          fontSize: '12px',
          cursor: loading ? 'default' : 'pointer',
          opacity: loading ? 0.6 : 1,
        }}
      >
        {loading ? 'Sending…' : 'Invite to portal'}
      </button>
      {message && (
        <div style={{
          fontSize: '12px',
          color: message.type === 'success' ? '#8DB4A0' : '#e87461',
          textAlign: 'center' as const,
        }}>
          {message.text}
        </div>
      )}
    </div>
  )
}
