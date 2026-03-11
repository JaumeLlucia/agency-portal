'use client'

import { useState, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  // Handle hash-based tokens (Supabase implicit flow fallback)
  useEffect(() => {
    const hash = window.location.hash
    if (!hash.includes('access_token=')) return

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return

      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('client_user_id', session.user.id)
        .single()

      window.location.replace(client ? '/portal' : '/dashboard')
    })
  }, [])

  async function handleLogin() {
    setError('')
    const trimmed = email.trim()
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address.')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      setSent(true)
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6',
      fontFamily: 'system-ui, sans-serif',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{ width: '100%', maxWidth: '380px', padding: '0 24px' }}>

        <div style={{ marginBottom: '48px', textAlign: 'center' }}>
          <div style={{ fontSize: '20px', fontWeight: '500', marginBottom: '8px' }}>Agency</div>
          <div style={{ fontSize: '13px', color: '#555' }}>Sign in to continue</div>
        </div>

        {sent ? (
          <div style={{
            background: '#141414', border: '1px solid #1e1e1e',
            borderRadius: '12px', padding: '32px', textAlign: 'center',
          }}>
            <div style={{ fontSize: '24px', marginBottom: '16px' }}>✉️</div>
            <div style={{ fontSize: '15px', marginBottom: '8px' }}>Check your email</div>
            <div style={{ fontSize: '13px', color: '#555', lineHeight: 1.6 }}>
              We sent a magic link to <strong style={{ color: '#888' }}>{email}</strong>.
              Click it to sign in — no password needed.
            </div>
            <button
              onClick={() => { setSent(false); setEmail('') }}
              style={{
                marginTop: '24px', fontSize: '12px', color: '#444',
                background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline',
              }}
            >
              Use a different email
            </button>
          </div>
        ) : (
          <div style={{
            background: '#141414', border: '1px solid #1e1e1e',
            borderRadius: '12px', padding: '32px',
          }}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{
                fontSize: '11px', letterSpacing: '2px', color: '#555',
                textTransform: 'uppercase', display: 'block', marginBottom: '8px',
              }}>
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                placeholder="you@example.com"
                autoFocus
                style={{
                  width: '100%', padding: '11px 12px',
                  background: '#111', border: '1px solid #2a2a2a',
                  borderRadius: '8px', color: '#f0ede6', fontSize: '14px',
                  boxSizing: 'border-box', outline: 'none',
                }}
              />
            </div>

            {error && (
              <div style={{
                fontSize: '13px', color: '#e87461',
                marginBottom: '16px', padding: '10px 12px',
                background: '#2a1a1a', borderRadius: '6px',
              }}>
                {error}
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={loading}
              style={{
                width: '100%', padding: '12px',
                background: loading ? '#1a1a1a' : '#f0ede6',
                color: loading ? '#444' : '#0f0f0f',
                border: 'none', borderRadius: '8px',
                fontSize: '14px', fontWeight: '500',
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {loading ? 'Sending...' : 'Send magic link'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}