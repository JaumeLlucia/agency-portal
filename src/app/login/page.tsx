'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin() {
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      setError(error.message)
    } else {
      setSent(true)
    }
    setLoading(false)
  }

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: '#0f0f0f',
    }}>
      <div style={{
        background: '#1a1a1a', border: '1px solid #2a2a2a',
        borderRadius: '12px', padding: '40px', width: '100%', maxWidth: '400px',
      }}>
        <h1 style={{ color: '#f5f5f5', fontSize: '22px', fontWeight: '500', marginBottom: '8px' }}>
          Agency Portal
        </h1>
        <p style={{ color: '#666', fontSize: '14px', marginBottom: '32px' }}>
          Enter your email to receive a login link.
        </p>

        {sent ? (
          <div style={{ color: '#8DB4A0', fontSize: '14px', lineHeight: '1.7' }}>
            ✓ Link sent to <strong>{email}</strong>.<br />
            Check your inbox and click the link to log in.
          </div>
        ) : (
          <>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              style={{
                width: '100%', padding: '12px', background: '#111',
                border: '1px solid #2a2a2a', borderRadius: '8px',
                color: '#f5f5f5', fontSize: '14px', marginBottom: '12px',
                boxSizing: 'border-box', outline: 'none',
              }}
            />
            {error && (
              <p style={{ color: '#e87461', fontSize: '13px', marginBottom: '12px' }}>{error}</p>
            )}
            <button
              onClick={handleLogin}
              disabled={loading || !email}
              style={{
                width: '100%', padding: '12px', background: '#f5f5f5',
                color: '#0f0f0f', border: 'none', borderRadius: '8px',
                fontSize: '14px', fontWeight: '600', cursor: 'pointer',
                opacity: loading || !email ? 0.4 : 1,
              }}
            >
              {loading ? 'Sending...' : 'Send login link'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}