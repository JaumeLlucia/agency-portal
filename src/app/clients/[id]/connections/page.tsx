'use client'

import { useState, useEffect } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Link from 'next/link'

type Account = {
  platform: string
  platform_user_id: string
  token_expires_at: string | null
  scopes: string[]
}

const PLATFORM_INFO: Record<string, { label: string; icon: string; color: string }> = {
  instagram: { label: 'Instagram', icon: '◈', color: '#C4956A' },
  linkedin:  { label: 'LinkedIn',  icon: '◆', color: '#8AA8D4' },
  tiktok:    { label: 'TikTok',    icon: '◉', color: '#e87461' },
}

export default function ConnectionsPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const clientId = params.id as string

  const [accounts, setAccounts] = useState<Account[]>([])
  const [clientName, setClientName] = useState('')
  const [loading, setLoading] = useState(true)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    const connected = searchParams.get('connected')
    const error = searchParams.get('error')
    if (connected) setBanner({ type: 'success', message: `${PLATFORM_INFO[connected]?.label || connected} connected successfully.` })
    if (error) setBanner({ type: 'error', message: decodeURIComponent(error) })
  }, [searchParams])

  useEffect(() => {
    async function load() {
      const [accRes, clientRes] = await Promise.all([
        fetch(`/api/connections?client_id=${clientId}`),
        fetch(`/api/clients/${clientId}`),
      ])
      if (accRes.ok) {
        const data = await accRes.json()
        setAccounts(data.accounts || [])
      }
      if (clientRes.ok) {
        const data = await clientRes.json()
        setClientName(data.client?.name || '')
      }
      setLoading(false)
    }
    load()
  }, [clientId])

  async function disconnect(platform: string) {
    if (!confirm(`Disconnect ${PLATFORM_INFO[platform]?.label || platform}? You can reconnect at any time.`)) return
    setDisconnecting(platform)
    const res = await fetch(`/api/connections?client_id=${clientId}&platform=${platform}`, { method: 'DELETE' })
    if (res.ok) {
      setAccounts(prev => prev.filter(a => a.platform !== platform))
      setBanner({ type: 'success', message: `${PLATFORM_INFO[platform]?.label || platform} disconnected.` })
    } else {
      setBanner({ type: 'error', message: 'Disconnect failed. Try again.' })
    }
    setDisconnecting(null)
  }

  const card: React.CSSProperties = {
    background: '#141414',
    border: '1px solid #1e1e1e',
    borderRadius: '12px',
    padding: '24px',
  }

  const PLATFORMS = ['instagram', 'linkedin', 'tiktok']

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>

      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '16px 32px', display: 'flex', alignItems: 'center', gap: '16px' }}>
        <Link href={`/clients/${clientId}`} style={{ fontSize: '13px', color: '#555', textDecoration: 'none' }}>
          {'←'} {clientName || 'Client'}
        </Link>
        <span style={{ color: '#2a2a2a' }}>|</span>
        <span style={{ fontSize: '13px', color: '#888' }}>Social Connections</span>
      </div>

      <div style={{ maxWidth: '640px', margin: '0 auto', padding: '40px 24px' }}>

        {banner && (
          <div style={{
            marginBottom: '24px', padding: '12px 16px', borderRadius: '8px', fontSize: '13px',
            background: banner.type === 'success' ? '#0a1a0a' : '#1a0a0a',
            border: `1px solid ${banner.type === 'success' ? '#3a5a3a' : '#5a2a2a'}`,
            color: banner.type === 'success' ? '#8DB4A0' : '#e87461',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            {banner.message}
            <button onClick={() => setBanner(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '16px', lineHeight: '1' }}>x</button>
          </div>
        )}

        <div style={{ marginBottom: '32px' }}>
          <div style={{ fontSize: '18px', fontWeight: 300, marginBottom: '6px' }}>Social accounts</div>
          <p style={{ fontSize: '13px', color: '#555', margin: 0 }}>
            Connect social accounts to enable publishing directly from the portal.
            Tokens are long-lived (60 days) and auto-renew on reconnection.
          </p>
        </div>

        {loading ? (
          <div style={{ fontSize: '13px', color: '#444' }}>Loading...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {PLATFORMS.map(platform => {
              const info = PLATFORM_INFO[platform]
              const account = accounts.find(a => a.platform === platform)
              const isConnected = !!account
              const expiresAt = account?.token_expires_at ? new Date(account.token_expires_at) : null
              const isExpired = expiresAt ? expiresAt < new Date() : false
              const daysLeft = expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / 86400000) : null

              return (
                <div key={platform} style={{ ...card, display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '10px', flexShrink: 0,
                    background: `${info.color}18`, border: `1px solid ${info.color}33`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '18px', color: info.color,
                  }}>
                    {info.icon}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '3px' }}>{info.label}</div>
                    {isConnected ? (
                      <div style={{ fontSize: '12px', color: isExpired ? '#e87461' : daysLeft !== null && daysLeft <= 14 ? '#C4956A' : '#555' }}>
                        {isExpired
                          ? 'Token expired - reconnect to resume publishing'
                          : daysLeft !== null && daysLeft <= 14
                          ? `Expires in ${daysLeft} day${daysLeft !== 1 ? 's' : ''} - reconnect soon`
                          : `Connected - account ${account.platform_user_id}`}
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: '#444' }}>Not connected</div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    {isConnected && (
                      <button
                        onClick={() => disconnect(platform)}
                        disabled={disconnecting === platform}
                        style={{
                          padding: '7px 14px', background: 'transparent', border: '1px solid #3a2a2a',
                          borderRadius: '6px', color: '#884444', fontSize: '12px', cursor: 'pointer',
                        }}
                      >
                        {disconnecting === platform ? 'Removing...' : 'Disconnect'}
                      </button>
                    )}
                    {platform === 'instagram' ? (
                      <a
                        href={`/api/auth/instagram?client_id=${clientId}`}
                        style={{
                          padding: '7px 14px', borderRadius: '6px', fontSize: '12px', textDecoration: 'none',
                          background: isConnected ? 'transparent' : '#1a2a1a',
                          border: isConnected ? '1px solid #2a2a2a' : '1px solid #3a5a3a',
                          color: isConnected ? '#666' : '#8DB4A0',
                          display: 'inline-block',
                        }}
                      >
                        {isConnected ? (isExpired ? 'Reconnect' : 'Refresh token') : 'Connect'}
                      </a>
                    ) : (
                      <span style={{
                        padding: '7px 14px', borderRadius: '6px', fontSize: '12px',
                        border: '1px solid #2a2a2a', color: '#333',
                      }}>
                        Coming soon
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div style={{ marginTop: '32px', padding: '16px', background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: '8px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#444', textTransform: 'uppercase' as const, marginBottom: '8px' }}>Requirements</div>
          <ul style={{ fontSize: '12px', color: '#555', margin: 0, padding: '0 0 0 16px', lineHeight: '1.8' }}>
            <li>Instagram must be a Professional account (Business or Creator)</li>
            <li>Your account must be added as a Tester in the Meta App (while app is in development mode)</li>
            <li>Uses Instagram Login API — no Facebook Page required</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
