/**
 * /api/brand/images/[id]
 *
 * PATCH  → update tags, description, is_default
 * DELETE → remove asset (and its storage object)
 */

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const supabase = getSupabase()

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
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const supabase = getSupabase()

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
