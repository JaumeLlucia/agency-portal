// Client-facing connections endpoint. Returns the authenticated client's
// social accounts including Instagram profile info for display in /portal/settings.

import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress
  if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .single()

  if (!client) return NextResponse.json({ error: 'Not a client account' }, { status: 403 })

  const { data: accounts } = await supabase
    .from('social_accounts')
    .select('platform, platform_user_id, ig_username, ig_profile_picture_url, token_expires_at')
    .eq('client_id', client.id)

  return NextResponse.json({ accounts: accounts || [] })
}

export async function DELETE(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress
  if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const platform = req.nextUrl.searchParams.get('platform')
  if (!platform) return NextResponse.json({ error: 'platform required' }, { status: 400 })

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .single()

  if (!client) return NextResponse.json({ error: 'Not a client account' }, { status: 403 })

  await supabase
    .from('social_accounts')
    .delete()
    .eq('client_id', client.id)
    .eq('platform', platform)

  return NextResponse.json({ success: true })
}
