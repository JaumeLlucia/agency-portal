/**
 * /api/brand/images/[id]
 *
 * PATCH  → update tags, description, is_default
 * DELETE → remove asset (and its storage object)
 */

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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const supabase = await getSupabase()

  const updates: Record<string, any> = { updated_at: new Date().toISOString() }

  if (Array.isArray(body.tags)) {
    updates.tags = body.tags
      .map((t: any) => String(t).trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8)
  }
  if (typeof body.description === 'string') {
    updates.description = body.description.trim().slice(0, 300) || null
  }
  if (typeof body.is_default === 'boolean') {
    updates.is_default = body.is_default
  }

  const { data, error } = await supabase
    .from('brand_image_assets')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ image: data })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await getSupabase()

  const { data: row } = await supabase
    .from('brand_image_assets')
    .select('storage_path')
    .eq('id', id)
    .single()

  if (row?.storage_path) {
    // Try both buckets; ignore errors silently
    await supabase.storage.from('brand-images').remove([row.storage_path]).catch(() => null)
    await supabase.storage.from('content-images').remove([row.storage_path]).catch(() => null)
  }

  const { error } = await supabase.from('brand_image_assets').delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ deleted: true })
}
