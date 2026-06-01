import { createServiceClient } from '@/lib/supabase-server'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { sanitizePlatforms } from '@/lib/tier-config'
import { parseBody, ClientUpdateSchema } from '@/lib/validate'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const supabase = getSupabase()

  const { data: client, error } = await supabase
    .from('clients')
    .select('id, name, tier, status, industry, email, created_at, client_user_id, platforms')
    .eq('id', id)
    .single()

  if (error || !client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  return NextResponse.json({ client })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const supabase = getSupabase()

  // Delete child rows in dependency order to avoid FK constraint violations.
  // content_calendars has no CASCADE, so it must be deleted before clients.
  await supabase.from('content_items').delete().eq('client_id', id)
  await supabase.from('content_calendars').delete().eq('client_id', id)
  await supabase.from('brand_profiles').delete().eq('client_id', id)

  const { error } = await supabase
    .from('clients')
    .delete()
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ deleted: true })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const { data: body, error: validationError } = await parseBody(req, ClientUpdateSchema)
  if (validationError) return validationError

  const supabase = getSupabase()
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }

  if (body.name !== undefined) updates.name = body.name
  if (body.industry !== undefined) updates.industry = body.industry
  if (body.tier !== undefined) updates.tier = body.tier
  if (body.status !== undefined) updates.status = body.status
  if (body.email !== undefined) updates.email = body.email

  if (body.platforms !== undefined) {
    updates.platforms = sanitizePlatforms(body.platforms, (body.tier || 'starter'))
  }

  const { data: client, error } = await supabase
    .from('clients')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ client })
}