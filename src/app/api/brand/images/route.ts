/**
 * /api/brand/images
 *
 * Tagged brand image library — replaces the flat brand_profiles.brand_images
 * JSONB blob with a real table that supports tagging, descriptions, and a
 * "default" flag (for always-on anchors like the brand logo).
 *
 * The smart image picker (src/lib/image-picker.ts) reads from this table to
 * pick 0-3 most-relevant images per generated piece. The legacy JSONB stays
 * intact for backward compat with anything still reading getBrandImageUrls().
 *
 * GET   ?client_id=...   → list assets for a client
 * POST  multipart/form-data { client_id, file, tags (csv), description?, is_default? }
 *
 * THESIS NOTE: A tagged image library is what unlocks per-piece reference
 * injection — Claude can pick which images matter for THIS brief, instead of
 * always passing every brand image to fal.ai.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE_BYTES = 8 * 1024 * 1024 // 8MB

const KNOWN_TAGS = [
  'logo', 'product', 'food', 'space', 'founder', 'team',
  'lifestyle', 'detail', 'packaging', 'campaign', 'exterior', 'interior',
] as const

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

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const client_id = (url.searchParams.get('client_id') || '').trim().slice(0, 36)
  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('brand_image_assets')
    .select('*')
    .eq('client_id', client_id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ images: data ?? [], known_tags: KNOWN_TAGS })
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const client_id = String(formData.get('client_id') || '').trim().slice(0, 36)
  const file = formData.get('file') as File | null
  const tagsRaw = String(formData.get('tags') || '').trim()
  const description = String(formData.get('description') || '').trim().slice(0, 300)
  const is_default = formData.get('is_default') === 'true'

  if (!client_id || !file) {
    return NextResponse.json({ error: 'client_id and file are required' }, { status: 400 })
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: 'Only JPEG, PNG, WebP are accepted' }, { status: 400 })
  }
  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'File must be under 8MB' }, { status: 400 })
  }

  const tags = tagsRaw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8)

  const buffer = Buffer.from(await file.arrayBuffer())
  const id = crypto.randomUUID()
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
  const storage_path = `brand-library/${client_id}/${id}.${ext}`

  const bucket = 'brand-images'
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storage_path, buffer, { contentType: file.type, upsert: false })

  if (uploadError) {
    // Fall back to content-images bucket (already exists in this project)
    const fallback = 'content-images'
    const { error: fallbackErr } = await supabase.storage
      .from(fallback)
      .upload(storage_path, buffer, { contentType: file.type, upsert: false })
    if (fallbackErr) {
      return NextResponse.json({ error: `Storage failed: ${uploadError.message}` }, { status: 500 })
    }
    const { data: pub } = supabase.storage.from(fallback).getPublicUrl(storage_path)
    return await insertRow(supabase, id, client_id, pub.publicUrl, storage_path, tags, description, is_default)
  }

  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(storage_path)
  return await insertRow(supabase, id, client_id, pub.publicUrl, storage_path, tags, description, is_default)
}

async function insertRow(
  supabase: any,
  id: string,
  client_id: string,
  url: string,
  storage_path: string,
  tags: string[],
  description: string,
  is_default: boolean,
) {
  const { data, error } = await supabase
    .from('brand_image_assets')
    .insert({
      id,
      client_id,
      url,
      storage_path,
      tags,
      description: description || null,
      is_default,
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ image: data })
}
