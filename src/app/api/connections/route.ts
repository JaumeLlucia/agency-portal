// Flat connections API — matches the calls from the connections page UI.
// The page calls /api/connections?client_id=X rather than /api/clients/[id]/connections.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { decryptToken, maskToken } from '@/lib/crypto-tokens'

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

export async function GET(req: NextRequest) {
  const clientId = req.nextUrl.searchParams.get('client_id')
  if (!clientId) return NextResponse.json({ error: 'client_id required' }, { status: 400 })

  const supabase = await getSupabase()
  const { data: accounts, error } = await supabase
    .from('social_accounts')
    .select('id, platform, platform_user_id, access_token, token_expires_at, created_at')
    .eq('client_id', clientId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const masked = (accounts || []).map(a => ({
    ...a,
    access_token: a.access_token ? maskToken(decryptToken(a.access_token)) : null,
    connected: !!a.access_token,
    scopes: [],
  }))

  return NextResponse.json({ accounts: masked })
}

export async function DELETE(req: NextRequest) {
  const clientId = req.nextUrl.searchParams.get('client_id')
  const platform = req.nextUrl.searchParams.get('platform')

  if (!clientId || !platform) {
    return NextResponse.json({ error: 'client_id and platform required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const { error } = await supabase
    .from('social_accounts')
    .delete()
    .eq('client_id', clientId)
    .eq('platform', platform)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
