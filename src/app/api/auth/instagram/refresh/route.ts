// Refreshes an Instagram long-lived token before it expires.
// Instagram allows refreshing tokens that haven't expired yet (valid for 60 more days).
// Called by WF-12 or manually from the connections page via POST /api/auth/instagram/refresh.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken, decryptToken } from '@/lib/crypto-tokens'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const clientId = String(body.client_id || '').trim()

  if (!clientId) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()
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
