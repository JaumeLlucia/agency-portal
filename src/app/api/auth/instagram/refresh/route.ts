// Refreshes an Instagram long-lived token before it expires.
// Instagram allows refreshing tokens that haven't expired yet (valid for 60 more days).
// Called by WF-12 or manually from the connections page via POST /api/auth/instagram/refresh.

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken, decryptToken } from '@/lib/crypto-tokens'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function POST(req: NextRequest) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()
  const clientId = String(body.client_id || '').trim()

  if (!clientId) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = getSupabase()
  const { data: account, error } = await supabase
    .from('social_accounts')
    .select('id, access_token, token_expires_at')
    .eq('client_id', clientId)
    .eq('platform', 'instagram')
    .single()

  if (error || !account?.access_token) {
    return NextResponse.json(
      { error: 'No Instagram connection found for this client' },
      { status: 404 }
    )
  }

  // Check if already expired — refresh only works on valid tokens
  if (account.token_expires_at && new Date(account.token_expires_at) < new Date()) {
    return NextResponse.json(
      { error: 'Token has already expired. Reconnect via the connections page.' },
      { status: 400 }
    )
  }

  try {
    const currentToken = decryptToken(account.access_token)
    const refreshRes = await fetch(
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${currentToken}`
    )
    const refreshData = await refreshRes.json()

    if (refreshData.error || !refreshData.access_token) {
      const msg = refreshData.error?.message || 'Token refresh failed'
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    const newToken: string = refreshData.access_token
    const expiresIn: number = refreshData.expires_in || 5184000
    const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

    await supabase
      .from('social_accounts')
      .update({
        access_token: encryptToken(newToken),
        token_expires_at: tokenExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', account.id)

    return NextResponse.json({ success: true, expires_at: tokenExpiresAt })

  } catch (err: any) {
    return NextResponse.json({ error: `Refresh failed: ${err.message}` }, { status: 500 })
  }
}
