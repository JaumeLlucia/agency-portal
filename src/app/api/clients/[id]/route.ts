import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { isValidTier, sanitizePlatforms } from '@/lib/tier-config'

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

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await getSupabase()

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
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await getSupabase()

  // Delete related content_items and brand_profiles first to avoid FK errors
  await supabase.from('content_items').delete().eq('client_id', id)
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
  const { id } = await params
  const supabase = await getSupabase()
  const body = await req.json()

  const stringFields = ['name', 'industry', 'tier', 'status', 'email']
  const updates: Record<string, any> = { updated_at: new Date().toISOString() }

  for (const key of stringFields) {
    if (body[key] !== undefined) {
      updates[key] = String(body[key]).trim().slice(0, 500)
    }
  }

  // platforms requires array handling + tier enforcement
  if (body.platforms !== undefined && Array.isArray(body.platforms)) {
    const tier = (updates.tier || body.tier || 'starter') as string
    const resolvedTier = isValidTier(tier) ? tier : 'starter'
    updates.platforms = sanitizePlatforms(body.platforms, resolvedTier)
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