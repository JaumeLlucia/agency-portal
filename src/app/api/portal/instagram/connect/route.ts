// Client-facing Instagram OAuth initiation.
// Unlike /api/auth/instagram (operator-only), this derives client_id from the
// Clerk session so a logged-in client can connect their own Instagram account.

import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { signState } from '@/lib/oauth-state'

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.redirect(new URL('/login', req.url))

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress
  if (!email) return NextResponse.redirect(new URL('/login', req.url))

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .single()

  if (!client) return NextResponse.redirect(new URL('/dashboard', req.url))

  const igAppId = process.env.INSTAGRAM_APP_ID
  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  if (!igAppId || !appUrl) {
    return NextResponse.json({ error: 'Instagram not configured' }, { status: 500 })
  }

  const redirectUri = `${appUrl}/api/auth/instagram/callback`
  const state = signState(client.id)

  const authUrl = new URL('https://www.instagram.com/oauth/authorize')
  authUrl.searchParams.set('client_id', igAppId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', 'instagram_business_basic,instagram_business_content_publish')
  authUrl.searchParams.set('state', state)

  // Store return destination in a short-lived cookie so the callback redirects
  // back to the portal settings page instead of the operator connections page.
  const res = NextResponse.redirect(authUrl)
  res.cookies.set('ig_oauth_return', `${appUrl}/portal/settings`, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 600,
    path: '/',
  })
  return res
}
