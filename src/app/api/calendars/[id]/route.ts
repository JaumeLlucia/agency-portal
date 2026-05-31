/**
 * GET  /api/calendars/[id]  — fetch a single calendar record
 * PATCH /api/calendars/[id] — update calendar status (approved, rejected, etc.)
 *
 * Used by WF-02 Calendar Approval Handler to read the calendar and update its status
 * after the operator approves or rejects it.
 */

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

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

function getSupabase() { return createServiceClient() }

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = getSupabase()

  const { data, error } = await supabase
    .from('content_calendars')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: error?.message || 'Not found' }, { status: 404 })
  }

  return NextResponse.json(data)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const body = await req.json().catch(() => ({}))

  const ALLOWED_STATUSES = ['draft', 'pending_review', 'approved', 'rejected', 'published']
  const updates: Record<string, any> = { updated_at: new Date().toISOString() }

  if (body.status && ALLOWED_STATUSES.includes(body.status)) {
    updates.status = body.status
  }
  if (body.approved_at) updates.approved_at = body.approved_at
  if (body.rejected_at) updates.rejected_at = body.rejected_at
  if (body.feedback) updates.feedback = body.feedback

  const supabase = getSupabase()

  const { data, error } = await supabase
    .from('content_calendars')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data)
}
