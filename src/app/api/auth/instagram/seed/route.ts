// One-shot bootstrap: stores the goikogrill Instagram credentials from env vars
// into social_accounts, so the publish route can find them without a full OAuth flow.
// Protected by WEBHOOK_SECRET. Call once per environment (local + Vercel).
//
// POST /api/auth/instagram/seed
// Headers: x-webhook-secret: <WEBHOOK_SECRET>
// Body: { "client_id": "<goikogrill uuid from supabase>" }

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken } from '@/lib/crypto-tokens'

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
  const secret = req.headers.get('x-webhook-secret')
  if (secret !== process.env.WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const clientId = String(body.client_id || '').trim()
  if (!clientId) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const accessToken = process.env.GOIKOGRILL_IG_ACCESS_TOKEN?.trim()
  const igUserId = process.env.INSTAGRAM_USER_ID?.trim()

  if (!accessToken || !igUserId) {
    return NextResponse.json(
      { error: 'GOIKOGRILL_IG_ACCESS_TOKEN or INSTAGRAM_USER_ID not set in env' },
      { status: 500 }
    )
  }

  // Assume token was just issued — set expiry to 60 days from now
  const tokenExpiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString()

  const supabase = await getSupabase()
  const { data: existing } = await supabase
    .from('social_accounts')
    .select('id')
    .eq('client_id', clientId)
    .eq('platform', 'instagram')
    .single()

  if (existing) {
    const { error } = await supabase
      .from('social_accounts')
      .update({
        access_token: encryptToken(accessToken),
        platform_user_id: igUserId,
        token_expires_at: tokenExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true, action: 'updated', ig_user_id: igUserId })
  }

  const { error } = await supabase
    .from('social_accounts')
    .insert({
      client_id: clientId,
      platform: 'instagram',
      access_token: encryptToken(accessToken),
      platform_user_id: igUserId,
      ig_user_id: igUserId,
      token_expires_at: tokenExpiresAt,
      connected_at: new Date().toISOString(),
    })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, action: 'created', ig_user_id: igUserId })
}
