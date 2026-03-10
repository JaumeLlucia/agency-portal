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

const ALLOWED_STATUSES = ['draft', 'scheduled', 'in_review', 'approved', 'revision_requested', 'failed']

export async function GET(
  _req: NextRequest,
  { params }: { params: { item_id: string } }
) {
  const supabase = await getSupabase()

  const { data: item, error } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', params.item_id)
    .single()

  if (error || !item) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  return NextResponse.json({ item })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { item_id: string } }
) {
  const supabase = await getSupabase()
  const body = await req.json()

  // Build a safe update object — only allow known fields
  const updates: Record<string, any> = { updated_at: new Date().toISOString() }

  if (body.caption !== undefined) {
    updates.caption = String(body.caption).trim().slice(0, 2200)
  }
  if (body.hashtags !== undefined) {
    updates.hashtags = Array.isArray(body.hashtags)
      ? body.hashtags.slice(0, 30).map((h: any) => String(h).trim().replace(/^#/, '').slice(0, 100))
      : []
  }
  if (body.status !== undefined && ALLOWED_STATUSES.includes(body.status)) {
    updates.status = body.status
  }
  if (body.revision_notes !== undefined) {
    updates.revision_notes = String(body.revision_notes).trim().slice(0, 1000)
  }
  if (body.scheduled_at !== undefined) {
    updates.scheduled_at = body.scheduled_at ? new Date(body.scheduled_at).toISOString() : null
  }
  if (body.image_url !== undefined) {
    updates.image_url = String(body.image_url).trim().slice(0, 500)
  }

  // Log to learning loop if approving
  if (body.status === 'approved') {
    const { data: existing } = await supabase
      .from('content_items')
      .select('client_id, caption, pillar, platform, content_type')
      .eq('id', params.item_id)
      .single()

    if (existing) {
    // Graceful — RPC may not exist yet, wrap in try/catch
try {
  await supabase.rpc('append_approved_example', {
    p_client_id: existing.client_id,
    p_item_id: params.item_id,
    p_platform: existing.platform,
    p_content_type: existing.content_type,
    p_pillar: existing.pillar,
  })
} catch {
  // RPC not yet deployed — skip silently
}
    }
  }

  const { data: item, error } = await supabase
    .from('content_items')
    .update(updates)
    .eq('id', params.item_id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ item })
}