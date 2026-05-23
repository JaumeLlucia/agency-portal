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
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

const ALLOWED_STATUSES = [
  'draft',
  'pending_generation',
  'generating',         // n8n WF-GEN actively producing the asset
  'scheduled',
  'in_review',
  'client_review',
  'approved',
  'revision_requested',
  'failed',
  'published',
  'assembling',
  'assembling_complete',
  'generated',
  'rejected',
  'discarded',          // either party killed the item; UI treats same as 'rejected'
]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const supabase = await getSupabase()

  const { error } = await supabase
    .from('content_items')
    .delete()
    .eq('id', item_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ deleted: true })
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const supabase = await getSupabase()

  const { data: item, error } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .single()

  if (error || !item) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  return NextResponse.json({ item })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ item_id: string }> }
) {
  const { item_id } = await params
  const supabase = await getSupabase()
  const body = await req.json()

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
  if (body.voiceover_url !== undefined) {
    updates.voiceover_url = String(body.voiceover_url).trim().slice(0, 500)
  }
  if (body.approval_notes !== undefined) {
    updates.approval_notes = String(body.approval_notes).trim().slice(0, 500)
  }
  if (body.platform_post_id !== undefined) {
    updates.platform_post_id = String(body.platform_post_id).trim().slice(0, 200)
  }
  // Analytics fields set by WF-14 Post-Publication Analytics
  if (body.reach !== undefined) updates.reach = Number(body.reach) || 0
  if (body.impressions !== undefined) updates.impressions = Number(body.impressions) || 0
  if (body.likes !== undefined) updates.likes = Number(body.likes) || 0
  if (body.engagement_rate !== undefined) updates.engagement_rate = parseFloat(body.engagement_rate) || 0

  // ── Approval logic ──────────────────────────────────────────────────────────
  // Increment approved_count whenever content crosses any quality gate:
  //   'client_review' — operator sends to client (confirms quality)
  //   'approved'      — client or operator explicitly approves
  //   'published'     — operator publishes directly (most common path in solo-operator workflow)
  // Guard against double-counting: only increment if the item hasn't already cleared a gate.
  if (body.status === 'client_review' || body.status === 'approved' || body.status === 'published') {
    // Get the item to know which client it belongs to
    const { data: existing } = await supabase
      .from('content_items')
      .select('client_id, caption, pillar, platform, content_type, status')
      .eq('id', item_id)
      .single()

    const alreadyCounted = ['approved', 'client_review', 'published'].includes(existing?.status || '')
    if (existing && !alreadyCounted) {
      // Increment approved_count on brand_profiles
      const { data: brandProfile } = await supabase
        .from('brand_profiles')
        .select('approved_count')
        .eq('client_id', existing.client_id)
        .single()

      const newCount = (brandProfile?.approved_count || 0) + 1

      await supabase
        .from('brand_profiles')
        .update({ approved_count: newCount })
        .eq('client_id', existing.client_id)

      // Every 5 approvals, trigger learning extraction asynchronously
      // Fire-and-forget: don't block the PATCH response
      if (newCount % 5 === 0) {
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
        fetch(`${appUrl}/api/brand/extract-learnings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
          },
          body: JSON.stringify({ client_id: existing.client_id }),
        }).catch(err => console.error('Learning extraction failed silently:', err))
      }

      // Try the existing RPC for backward compatibility
      try {
        await supabase.rpc('append_approved_example', {
          p_client_id: existing.client_id,
          p_item_id: item_id,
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
    .eq('id', item_id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ item })
}