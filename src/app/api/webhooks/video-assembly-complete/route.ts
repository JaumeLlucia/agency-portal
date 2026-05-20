/**
 * POST /api/webhooks/video-assembly-complete
 *
 * Called by the n8n WF-VIDEO-ASSEMBLE workflow after FFmpeg finishes assembling
 * the final reel MP4 and uploads it to Supabase Storage.
 *
 * Body: { item_id, client_id, video_url }
 *
 * On success:
 *   - Sets content_items.video_url to the assembled MP4 URL
 *   - Sets status = 'in_review' so the item appears in the operator review queue
 *   - Marks the video_assembly generation_job as completed
 *   - Creates an operator notification
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  try {
    return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
  } catch {
    return false
  }
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const item_id   = String(body.item_id   || '').trim().slice(0, 36)
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const video_url = String(body.video_url || '').trim().slice(0, 2000)
  const error_msg = String(body.error     || '').trim().slice(0, 500)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // If the assembly workflow reported a failure, mark the item accordingly
  if (error_msg && !video_url) {
    await supabase
      .from('content_items')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', item_id)
    console.error(`video-assembly-complete: assembly failed for ${item_id}: ${error_msg}`)
    return NextResponse.json({ success: true, status: 'failed' })
  }

  if (!video_url) {
    return NextResponse.json({ error: 'video_url is required' }, { status: 400 })
  }

  // Set video_url and move item to in_review — operator can now watch and approve
  const { error: updateError } = await supabase
    .from('content_items')
    .update({
      video_url,
      status:     'in_review',
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  if (updateError) {
    console.error('video-assembly-complete update error:', updateError)
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  // Mark the queued assembly job as completed
  await supabase
    .from('generation_jobs')
    .update({ status: 'completed' })
    .eq('item_id', item_id)
    .eq('job_type', 'video_assembly')
    .eq('status', 'queued')
    .then(() => {}) // non-critical

  // Create operator notification so the item appears in the review queue badge
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
  try {
    await fetch(`${appUrl}/api/webhooks/notify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify({
        type:      'video_assembly_complete',
        item_id,
        client_id: client_id || null,
        message:   'Reel assembled and ready for review.',
        link:      `${appUrl}/dashboard`,
      }),
    })
  } catch { /* non-critical — notification is a bonus */ }

  console.log(`video-assembly-complete: item ${item_id} → in_review, video_url set`)
  return NextResponse.json({ success: true, item_id, status: 'in_review' })
}
