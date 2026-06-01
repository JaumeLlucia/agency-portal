// Scoped data feed for the client portal pages.
//
// Replaces the direct browser-side Supabase queries that the portal pages used
// to run with the public anon key. With deny-all RLS now enabled, anon reads
// return nothing, so the portal must go through this endpoint, which resolves
// the signed-in Clerk user to their client record and returns ONLY that
// client's own content_items via the service role.

import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

export async function GET() {
  const user = await currentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const email = user.emailAddresses[0]?.emailAddress
  if (!email) return NextResponse.json({ error: 'No email' }, { status: 400 })

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, tier, status, onboarding_status, portal_tutorial_done, subscription_status')
    .eq('email', email)
    .single()

  if (!client) return NextResponse.json({ error: 'Not a client' }, { status: 403 })

  const { data: items } = await supabase
    .from('content_items')
    .select(
      'id, platform, platforms, content_type, status, caption, image_url, hashtags, scheduled_at, published_at, created_at, title, pillar, direction, rationale, brief_revision_count'
    )
    .eq('client_id', client.id)
    .order('created_at', { ascending: false })

  return NextResponse.json({ client, items: items || [] })
}
