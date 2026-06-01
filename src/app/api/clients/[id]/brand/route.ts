import { createServiceClient } from '@/lib/supabase-server'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { parseBody, BrandProfileSchema } from '@/lib/validate'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: client_id } = await params
  const supabase = getSupabase()

  const { data: brand, error } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (error && error.code !== 'PGRST116') {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ brand: brand || null })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id: client_id } = await params
  const { data: body, error: validationError } = await parseBody(req, BrandProfileSchema)
  if (validationError) return validationError

  const supabase = getSupabase()

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', client_id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const { data, error } = await supabase
    .from('brand_profiles')
    .upsert({
      client_id,
      ...body,
      updated_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    }, { onConflict: 'client_id' })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ brand: data })
}