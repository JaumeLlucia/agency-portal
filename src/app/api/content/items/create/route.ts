import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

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
  const supabase = await getSupabase()
  const body = await req.json()

  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const platform     = String(body.platform || 'instagram').trim().slice(0, 30)
  const content_type = String(body.content_type || 'post').trim().slice(0, 30)
  const pillar       = String(body.pillar || '').trim().slice(0, 100)
  const direction    = String(body.direction || '').trim().slice(0, 500)
  const status       = String(body.status || 'in_review').trim()
  const scheduled_at = body.scheduled_at ? new Date(body.scheduled_at).toISOString() : null

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  // Verify client exists
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', client_id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const { data: item, error } = await supabase
    .from('content_items')
    .insert({
      client_id,
      platform,
      content_type,
      pillar,
      direction,
      status,
      scheduled_at,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ item })
}