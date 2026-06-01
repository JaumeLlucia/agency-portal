// POST /api/cron/token-refresh
//
// Proactively refreshes all social_accounts tokens expiring within DAYS_AHEAD days.
// Instagram long-lived tokens support refresh; LinkedIn does not (operator notification is sent instead).
// Called daily by WF-15 or manually with x-webhook-secret.

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken, decryptToken } from '@/lib/crypto-tokens'
import { timingSafeEqual } from 'crypto'

const DAYS_AHEAD = 10

function verifySecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  const incoming = req.headers.get('x-webhook-secret') || ''
  if (!secret || !incoming) return false
  try {
    return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  if (!verifySecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const now = new Date().toISOString()
  const cutoff = new Date(Date.now() + DAYS_AHEAD * 24 * 60 * 60 * 1000).toISOString()

  const { data: accounts, error } = await supabase
    .from('social_accounts')
    .select('id, client_id, platform, access_token, token_expires_at')
    .lte('token_expires_at', cutoff)
    .gt('token_expires_at', now)
    .in('platform', ['instagram', 'linkedin'])

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!accounts || accounts.length === 0) {
    return NextResponse.json({ refreshed: 0, failed: 0, message: 'No tokens approaching expiry.' })
  }

  let refreshed = 0
  let failed = 0
  const errors: string[] = []

  for (const account of accounts) {
    try {
      if (account.platform === 'instagram') {
        const currentToken = decryptToken(account.access_token)
        const res = await fetch(
          `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${currentToken}`
        )
        const data = await res.json()
        if (data.error || !data.access_token) {
          throw new Error(data.error?.message || 'IG refresh returned no token')
        }
        const expiresAt = new Date(
          Date.now() + (data.expires_in || 5184000) * 1000
        ).toISOString()
        await supabase
          .from('social_accounts')
          .update({
            access_token: encryptToken(data.access_token as string),
            token_expires_at: expiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq('id', account.id)
        refreshed++
      } else if (account.platform === 'linkedin') {
        // LinkedIn long-lived tokens (60 days) don't support server-side refresh.
        // Emit an operator notification so the client can be reconnected before expiry.
        await supabase.from('operator_notifications').insert({
          type: 'token_expiring',
          client_id: account.client_id,
          message: `LinkedIn token for client ${account.client_id} expires on ${account.token_expires_at}. Reconnect via Connections.`,
          data: { platform: 'linkedin', token_expires_at: account.token_expires_at },
          read: false,
          created_at: new Date().toISOString(),
        })
        errors.push(`linkedin client ${account.client_id}: notified (manual reconnect required)`)
      }
    } catch (err: any) {
      failed++
      errors.push(`${account.platform} client ${account.client_id}: ${err.message}`)
    }
  }

  return NextResponse.json({ refreshed, failed, errors })
}
