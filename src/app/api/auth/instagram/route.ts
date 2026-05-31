// Instagram Login API — OAuth initiation (July 2024+ system, no Facebook Page required).
// The connections page links here as /api/auth/instagram?client_id={uuid}.
// We carry client_id in an HMAC-signed, time-limited state param so the callback
// can restore it AND prove it was issued by us (OAuth CSRF protection).

import { NextResponse, type NextRequest } from 'next/server'
import { signState } from '@/lib/oauth-state'

export async function GET(req: NextRequest) {
  const clientId = req.nextUrl.searchParams.get('client_id')
  if (!clientId) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const igAppId = process.env.INSTAGRAM_APP_ID
  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  if (!igAppId || !appUrl) {
    return NextResponse.json(
      { error: 'INSTAGRAM_APP_ID or NEXT_PUBLIC_APP_URL not configured' },
      { status: 500 }
    )
  }

  const redirectUri = `${appUrl}/api/auth/instagram/callback`
  const state = signState(clientId)

  const authUrl = new URL('https://www.instagram.com/oauth/authorize')
  authUrl.searchParams.set('client_id', igAppId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', 'instagram_business_basic,instagram_business_content_publish')
  authUrl.searchParams.set('state', state)

  return NextResponse.redirect(authUrl)
}
