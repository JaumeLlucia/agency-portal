// Instagram Login API — OAuth callback.
// 1. Exchange auth code for short-lived token (api.instagram.com)
// 2. Exchange short-lived for long-lived 60-day token (graph.instagram.com)
// 3. Upsert into social_accounts for this client.

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken } from '@/lib/crypto-tokens'
import { verifyState } from '@/lib/oauth-state'

function getSupabase() { return createServiceClient() }

export async function GET(req: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL!
  const code = req.nextUrl.searchParams.get('code')
  const state = req.nextUrl.searchParams.get('state')
  const oauthError = req.nextUrl.searchParams.get('error')
  const oauthErrorDesc = req.nextUrl.searchParams.get('error_description')

  if (oauthError) {
    const msg = oauthErrorDesc || oauthError
    return NextResponse.redirect(
      `${appUrl}/clients?error=${encodeURIComponent(`Instagram denied access: ${msg}`)}`
    )
  }

  if (!code || !state) {
    return NextResponse.redirect(
      `${appUrl}/clients?error=${encodeURIComponent('OAuth failed: missing code or state')}`
    )
  }

  // Verify the HMAC-signed, time-limited state we issued in /api/auth/instagram.
  // Rejects forged or expired state (OAuth CSRF protection).
  const clientId = verifyState(state)
  if (!clientId || clientId.length < 10) {
    return NextResponse.redirect(
      `${appUrl}/clients?error=${encodeURIComponent('OAuth failed: invalid or expired state parameter')}`
    )
  }

  const igAppId = process.env.INSTAGRAM_APP_ID!
  const igAppSecret = process.env.INSTAGRAM_SECRET_KEY!
  const redirectUri = `${appUrl}/api/auth/instagram/callback`
  const errBase = `${appUrl}/clients/${clientId}/connections`

  try {
    // Step 1: auth code → short-lived token
    const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: igAppId,
        client_secret: igAppSecret,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        code,
      }),
    })
    const shortData = await shortRes.json()

    if (shortData.error_type || !shortData.access_token) {
      const msg = shortData.error_message || `Token exchange failed (${shortData.error_type})`
      return NextResponse.redirect(`${errBase}?error=${encodeURIComponent(msg)}`)
    }

    const shortToken: string = shortData.access_token
    const igUserId: string = String(shortData.user_id)

    // Step 2: short-lived → long-lived (60 days)
    const longRes = await fetch(
      `https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${igAppSecret}&access_token=${shortToken}`
    )
    const longData = await longRes.json()

    if (longData.error || !longData.access_token) {
      const msg = longData.error?.message || 'Long-lived token exchange failed'
      return NextResponse.redirect(`${errBase}?error=${encodeURIComponent(msg)}`)
    }

    const longToken: string = longData.access_token
    const expiresIn: number = longData.expires_in || 5184000 // 60 days fallback
    const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

    // Step 3: fetch profile info (instagram_business_basic)
    let igUsername: string | null = null
    let igProfilePicture: string | null = null
    try {
      const profileRes = await fetch(
        `https://graph.instagram.com/me?fields=id,username,profile_picture_url&access_token=${longToken}`
      )
      const profileData = await profileRes.json()
      if (!profileData.error) {
        igUsername = profileData.username || null
        igProfilePicture = profileData.profile_picture_url || null
      }
    } catch { /* non-fatal — publish still works without profile info */ }

    // Step 4: upsert into social_accounts
    const supabase = getSupabase()
    const { data: existing } = await supabase
      .from('social_accounts')
      .select('id')
      .eq('client_id', clientId)
      .eq('platform', 'instagram')
      .single()

    if (existing) {
      await supabase
        .from('social_accounts')
        .update({
          access_token: encryptToken(longToken),
          platform_user_id: igUserId,
          token_expires_at: tokenExpiresAt,
          ig_username: igUsername,
          ig_profile_picture_url: igProfilePicture,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    } else {
      await supabase
        .from('social_accounts')
        .insert({
          client_id: clientId,
          platform: 'instagram',
          access_token: encryptToken(longToken),
          platform_user_id: igUserId,
          ig_user_id: igUserId,
          token_expires_at: tokenExpiresAt,
          ig_username: igUsername,
          ig_profile_picture_url: igProfilePicture,
          connected_at: new Date().toISOString(),
        })
    }

    // Step 5: redirect — portal clients go to /portal/settings, operator goes to /clients/{id}/connections
    const returnCookie = req.cookies.get('ig_oauth_return')?.value
    const successDest = returnCookie || `${appUrl}/clients/${clientId}/connections`
    const res = NextResponse.redirect(`${successDest}?connected=instagram`)
    res.cookies.delete('ig_oauth_return')
    return res

  } catch (err: any) {
    return NextResponse.redirect(
      `${errBase}?error=${encodeURIComponent(`OAuth error: ${err.message}`)}`
    )
  }
}
