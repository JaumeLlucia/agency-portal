// Flat connections API — matches the calls from the connections page UI.
// The page calls /api/connections?client_id=X rather than /api/clients/[id]/connections.

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { decryptToken, maskToken } from '@/lib/crypto-tokens'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function GET(req: NextRequest) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const clientId = req.nextUrl.searchParams.get('client_id')
  if (!clientId) return NextResponse.json({ error: 'client_id required' }, { status: 400 })

  const supabase = getSupabase()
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
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const clientId = req.nextUrl.searchParams.get('client_id')
  const platform = req.nextUrl.searchParams.get('platform')

  if (!clientId || !platform) {
    return NextResponse.json({ error: 'client_id and platform required' }, { status: 400 })
  }

  const supabase = getSupabase()
  const { error } = await supabase
    .from('social_accounts')
    .delete()
    .eq('client_id', clientId)
    .eq('platform', platform)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
