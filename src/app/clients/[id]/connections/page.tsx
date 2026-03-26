'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import { PLATFORM_COLORS } from '@/lib/constants'

type Account = {
  id?: string
  platform: string
  access_token: string
  platform_user_id: string
  connected: boolean
}

const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', note: 'Requires a Meta developer app with Instagram Graph API access. Paste the Page Access Token and Instagram User ID.' },
  { key: 'linkedin', label: 'LinkedIn', note: 'Paste your LinkedIn access token and Person/Organization URN (e.g. urn:li:organization:12345).' },
  { key: 'tiktok', label: 'TikTok', note: 'Requires a TikTok for Developers app with Content Posting API access. Paste the access token.' },
]

export default function ConnectionsPage() {
  const params = useParams()
  const clientId = params.id as string

  const [client, setClient] = useState<any>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  // Form state per platform
  const [tokens, setTokens] = useState<Record<string, { access_token: string; platform_user_id: string }>>({
    instagram: { access_token: '', platform_user_id: '' },
    linkedin: { access_token: '', platform_user_id: '' },
    tiktok: { access_token: '', platform_user_id: '' },
  })

  useEffect(() => {
    async function load() {
      try {
        const [clientRes, accountsRes] = await Promise.all([
          fetch(`/api/clients/${clientId}`),
          fetch(`/api/clients/${clientId}/connections`),
        ])
        if (clientRes.ok) {
          const clientData = await clientRes.json()
          setClient(clientData)
        }
        if (accountsRes.ok) {
          const accountsData = await accountsRes.json()
          const connected = accountsData.accounts || []
          setAccounts(connected)
          // Pre-fill tokens for connected accounts (mask the token)
          const newTokens = { ...tokens }
          connected.forEach((a: any) => {
            if (newTokens[a.platform]) {
              newTokens[a.platform] = {
                access_token: a.access_token ? '••••••••' : '',
                platform_user_id: a.platform_user_id || '',
              }
            }
          })
          setTokens(newTokens)
        }
      } catch {
        setError('Failed to load')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [clientId])

  async function saveConnection(platform: string) {
    const t = tokens[platform]
    if (!t.access_token || t.access_token === '••••••••') {
      setError('Please enter a valid access token')
      return
    }

    setSaving(platform)
    setError('')
    setSuccess('')

    try {
      const res = await fetch(`/api/clients/${clientId}/connections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform,
          access_token: t.access_token,
          platform_user_id: t.platform_user_id,
        }),
      })
      const data = await res.json()

      if (res.ok) {
        setSuccess(`${platform} connected`)
        setAccounts(prev => {
          const exists = prev.find(a => a.platform === platform)
          if (exists) return prev.map(a => a.platform === platform ? { ...a, connected: true, platform_user_id: t.platform_user_id } : a)
          return [...prev, { platform, access_token: t.access_token, platform_user_id: t.platform_user_id, connected: true }]
        })
        setTokens(prev => ({
          ...prev,
          [platform]: { ...prev[platform], access_token: '••••••••' },
        }))
      } else {
        setError(data.error || 'Failed to save connection')
      }
    } catch {
      setError('Failed to save connection')
    } finally {
      setSaving(null)
    }
  }

  async function disconnect(platform: string) {
    setSaving(platform)
    setError('')
    setSuccess('')

    try {
      const res = await fetch(`/api/clients/${clientId}/connections?platform=${platform}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setAccounts(prev => prev.filter(a => a.platform !== platform))
        setTokens(prev => ({
          ...prev,
          [platform]: { access_token: '', platform_user_id: '' },
        }))
        setSuccess(`${platform} disconnected`)
      }
    } catch {
      setError('Failed to disconnect')
    } finally {
      setSaving(null)
    }
  }

  const isConnected = (platform: string) => accounts.some(a => a.platform === platform)

  const input: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: '#111',
    border: '1px solid #2a2a2a', borderRadius: '8px', color: '#f0ede6',
    fontSize: '13px', boxSizing: 'border-box', outline: 'none',
    fontFamily: 'monospace',
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ color: '#444' }}>Loading...</span>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>
      {/* Nav */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <a href={`/clients/${clientId}`} style={{ color: '#444', fontSize: '13px', textDecoration: 'none' }}>
          ← {client?.name || 'Client'}
        </a>
        <span style={{ color: '#2a2a2a' }}>|</span>
        <span style={{ fontSize: '13px' }}>Platform connections</span>
      </div>

      <div style={{ maxWidth: '700px', margin: '0 auto', padding: '40px 24px' }}>
        <h1 style={{ fontSize: '20px', fontWeight: '400', marginBottom: '8px' }}>Platform connections</h1>
        <p style={{ fontSize: '13px', color: '#555', marginBottom: '32px' }}>
          Connect social media accounts to enable automatic publishing. Paste access tokens from your platform developer tools.
        </p>

        {error && <div style={{ padding: '12px 16px', background: '#1a0a0a', border: '1px solid #e87461', borderRadius: '8px', color: '#e87461', fontSize: '13px', marginBottom: '20px' }}>{error}</div>}
        {success && <div style={{ padding: '12px 16px', background: '#0a1a0f', border: '1px solid #8DB4A0', borderRadius: '8px', color: '#8DB4A0', fontSize: '13px', marginBottom: '20px' }}>{success}</div>}

        {PLATFORMS.map(({ key, label, note }) => {
          const connected = isConnected(key)
          const color = PLATFORM_COLORS[key] || '#666'

          return (
            <div key={key} style={{
              background: '#141414', border: '1px solid #1e1e1e', borderRadius: '12px',
              padding: '24px', marginBottom: '16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: connected ? '#8DB4A0' : '#3a3a3a' }} />
                  <span style={{ fontSize: '15px', fontWeight: '500', color }}>{label}</span>
                </div>
                {connected && (
                  <span style={{ fontSize: '11px', color: '#8DB4A0', letterSpacing: '1px', textTransform: 'uppercase' }}>Connected</span>
                )}
              </div>

              <p style={{ fontSize: '12px', color: '#555', marginBottom: '16px', lineHeight: '1.5' }}>{note}</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: '#555', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>Access Token</label>
                  <input
                    type="password"
                    value={tokens[key]?.access_token || ''}
                    onChange={e => setTokens(prev => ({ ...prev, [key]: { ...prev[key], access_token: e.target.value } }))}
                    onFocus={e => { if (e.target.value === '••••••••') setTokens(prev => ({ ...prev, [key]: { ...prev[key], access_token: '' } })) }}
                    placeholder="Paste access token..."
                    style={input}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: '#555', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>
                    {key === 'linkedin' ? 'Person or Org URN' : 'Platform User ID'}
                  </label>
                  <input
                    value={tokens[key]?.platform_user_id || ''}
                    onChange={e => setTokens(prev => ({ ...prev, [key]: { ...prev[key], platform_user_id: e.target.value } }))}
                    placeholder={key === 'linkedin' ? 'urn:li:organization:12345' : 'User ID'}
                    style={input}
                  />
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                  <button
                    onClick={() => saveConnection(key)}
                    disabled={saving === key}
                    style={{
                      padding: '8px 20px', borderRadius: '6px', fontSize: '13px', cursor: 'pointer',
                      border: 'none', background: color, color: '#0f0f0f', fontWeight: '500',
                      opacity: saving === key ? 0.5 : 1,
                    }}
                  >
                    {saving === key ? 'Saving...' : connected ? 'Update' : 'Connect'}
                  </button>
                  {connected && (
                    <button
                      onClick={() => disconnect(key)}
                      disabled={saving === key}
                      style={{
                        padding: '8px 20px', borderRadius: '6px', fontSize: '13px', cursor: 'pointer',
                        border: '1px solid #2a2a2a', background: 'transparent', color: '#e87461',
                      }}
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
