/**
 * POST /api/portal/campaign-direction
 *
 * Client submits their monthly campaign direction — a brief note about any
 * special focus, sale, campaign, or seasonal theme for a given month.
 * Stored in content_calendars.campaign_direction.
 *
 * When the calendar is generated for that month, this direction is injected
 * into Claude's prompt alongside the brand DNA card.
 *
 * Auth: client session (anon key + auth.getUser). Ownership verified via
 * clients.client_user_id = user.id.
 *
 * Body: { month: 'YYYY-MM', direction: string }
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Look up client by auth user
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('client_user_id', user.id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const month = String(body.month || '').trim()
  const direction = String(body.direction || '').trim().slice(0, 2000)
  // monthly_brief is a shared strategy note editable by both operator and client
  const monthly_brief = body.monthly_brief !== undefined
    ? String(body.monthly_brief || '').trim().slice(0, 2000)
    : undefined

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'month is required (YYYY-MM format)' }, { status: 400 })
  }
  if (!direction && monthly_brief === undefined) {
    return NextResponse.json({ error: 'direction or monthly_brief is required' }, { status: 400 })
  }

  const upsertData: Record<string, any> = {
    client_id: client.id,
    month,
    updated_at: new Date().toISOString(),
  }
  if (direction) upsertData.campaign_direction = direction
  if (monthly_brief !== undefined) upsertData.monthly_brief = monthly_brief

  // Upsert content_calendars row with the campaign direction and/or monthly brief
  const { error } = await supabase
    .from('content_calendars')
    .upsert(upsertData, { onConflict: 'client_id,month' })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, month, direction, monthly_brief })
}

export async function GET(req: NextRequest) {
  const supabase = await getSupabase()

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('client_user_id', user.id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') || new Date().toISOString().slice(0, 7)

  const { data: calendar } = await supabase
    .from('content_calendars')
    .select('campaign_direction, monthly_brief, status, item_count')
    .eq('client_id', client.id)
    .eq('month', month)
    .single()

  return NextResponse.json({
    month,
    campaign_direction: calendar?.campaign_direction || null,
    monthly_brief: calendar?.monthly_brief || null,
    calendar_status: calendar?.status || null,
    item_count: calendar?.item_count || 0,
  })
}
