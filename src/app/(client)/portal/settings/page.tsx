'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'

type Account = {
  platform: string
  platform_user_id: string
  ig_username: string | null
  ig_profile_picture_url: string | null
  token_expires_at: string | null
}

export default function PortalSettingsPage() {
  const searchParams = useSearchParams()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [disconnecting, setDisconnecting] = useState(false)
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null)

  useEffect(() => {
    const connected = searchParams.get('connected')
    const error = searchParams.get('error')
    if (connected === 'instagram') setBanner({ type: 'success', msg: 'Instagram connected successfully.' })
    if (error) setBanner({ type: 'error', msg: decodeURIComponent(error) })
  }, [searchParams])

  useEffect(() => {
    fetch('/api/portal/connections')
      .then(r => r.json())
      .then(d => setAccounts(d.accounts || []))
      .finally(() => setLoading(false))
  }, [])

  async function disconnect() {
    if (!confirm('Disconnect Instagram? You can reconnect at any time.')) return
    setDisconnecting(true)
    const res = await fetch('/api/portal/connections?platform=instagram', { method: 'DELETE' })
    if (res.ok) {
      setAccounts([])
      setBanner({ type: 'success', msg: 'Instagram disconnected.' })
    } else {
      setBanner({ type: 'error', msg: 'Disconnect failed. Please try again.' })
    }
    setDisconnecting(false)
  }

  const ig = accounts.find(a => a.platform === 'instagram')
  const expiresAt = ig?.token_expires_at ? new Date(ig.token_expires_at) : null
  const isExpired = expiresAt ? expiresAt < new Date() : false
  const daysLeft = expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / 86400000) : null

  const card: React.CSSProperties = {
    background: '#fff', border: '1px solid var(--skapa-border)',
    borderRadius: 'var(--r-md)', padding: 24,
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '48px clamp(20px,4vw,24px)' }}>

      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: 'clamp(28px,4vw,40px)', color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 32 }}>
        Settings
      </h1>

      {banner && (
        <div style={{
          marginBottom: 24, padding: '12px 16px', borderRadius: 8, fontSize: 13,
          background: banner.type === 'success' ? 'rgba(45,69,48,0.08)' : 'rgba(155,59,47,0.08)',
          border: `1px solid ${banner.type === 'success' ? 'var(--skapa-forest)' : '#9b3b2f'}`,
          color: banner.type === 'success' ? 'var(--skapa-forest)' : '#9b3b2f',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          {banner.msg}
          <button onClick={() => setBanner(null)} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>×</button>
        </div>
      )}

      {/* Connected accounts section */}
      <div style={{ marginBottom: 10, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--skapa-slate)', fontWeight: 500 }}>
        Connected accounts
      </div>
      <p style={{ fontSize: 13.5, color: 'var(--skapa-bark)', margin: '0 0 20px', lineHeight: 1.6 }}>
        Connect your Instagram Business or Creator account to enable automatic publishing.
      </p>

      {loading ? (
        <div style={{ fontSize: 13, color: 'var(--skapa-slate)' }}>Loading…</div>
      ) : (
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>

            {/* Profile picture or placeholder */}
            <div style={{ flexShrink: 0, position: 'relative' }}>
              {ig?.ig_profile_picture_url ? (
                <img
                  src={ig.ig_profile_picture_url}
                  alt={ig.ig_username || 'Instagram'}
                  width={52}
                  height={52}
                  style={{ borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--skapa-border)', display: 'block' }}
                />
              ) : (
                <div style={{
                  width: 52, height: 52, borderRadius: '50%',
                  background: ig ? 'rgba(45,69,48,0.1)' : 'var(--skapa-linen)',
                  border: '2px solid var(--skapa-border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 22, color: 'var(--skapa-bark)',
                }}>
                  {ig ? '◈' : '○'}
                </div>
              )}
              {ig && (
                <div style={{
                  position: 'absolute', bottom: 0, right: 0,
                  width: 16, height: 16, borderRadius: '50%',
                  background: isExpired ? '#9b3b2f' : 'var(--skapa-forest)',
                  border: '2px solid #fff',
                }} />
              )}
            </div>

            {/* Account info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--skapa-fg)', marginBottom: 2 }}>
                Instagram
              </div>
              {ig ? (
                <>
                  {ig.ig_username && (
                    <div style={{ fontSize: 13, color: 'var(--skapa-forest)', fontWeight: 500, marginBottom: 2 }}>
                      @{ig.ig_username}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: isExpired ? '#9b3b2f' : daysLeft !== null && daysLeft <= 14 ? 'var(--skapa-bark)' : 'var(--skapa-slate)' }}>
                    {isExpired
                      ? 'Token expired — reconnect to resume publishing'
                      : daysLeft !== null && daysLeft <= 14
                      ? `Expires in ${daysLeft} day${daysLeft !== 1 ? 's' : ''} — reconnect soon`
                      : 'Connected'}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--skapa-slate)' }}>Not connected</div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              {ig && (
                <button
                  onClick={disconnect}
                  disabled={disconnecting}
                  style={{
                    padding: '7px 14px', background: 'transparent', border: '1px solid var(--skapa-border)',
                    borderRadius: 8, color: '#9b3b2f', fontSize: 12, cursor: 'pointer',
                  }}
                >
                  {disconnecting ? 'Removing…' : 'Disconnect'}
                </button>
              )}
              <a
                href="/api/portal/instagram/connect"
                style={{
                  padding: '7px 16px', borderRadius: 8, fontSize: 12, textDecoration: 'none', display: 'inline-block',
                  background: ig ? 'transparent' : 'var(--skapa-forest)',
                  border: ig ? '1px solid var(--skapa-border)' : 'none',
                  color: ig ? 'var(--skapa-slate)' : '#fff',
                  fontWeight: ig ? 400 : 500,
                }}
              >
                {ig ? (isExpired ? 'Reconnect' : 'Refresh') : 'Connect Instagram'}
              </a>
            </div>
          </div>

          {/* Requirements note */}
          {!ig && (
            <div style={{ marginTop: 16, padding: '12px 14px', background: 'var(--skapa-bg)', borderRadius: 8, border: '1px solid var(--skapa-border)' }}>
              <div style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--skapa-slate)', marginBottom: 6 }}>Requirements</div>
              <ul style={{ margin: 0, padding: '0 0 0 16px', fontSize: 12, color: 'var(--skapa-slate)', lineHeight: 1.8 }}>
                <li>Instagram must be a Professional account (Business or Creator)</li>
                <li>Your account must be added as a Tester in Meta while the app is in development</li>
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
