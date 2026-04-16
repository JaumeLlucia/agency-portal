/**
 * GET  /api/calendars/[id]  — fetch a single calendar record
 * PATCH /api/calendars/[id] — update calendar status (approved, rejected, etc.)
 *
 * Used by WF-02 Calendar Approval Handler to read the calendar and update its status
 * after the operator approves or rejects it.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = await getSupabase()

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

  const supabase = await getSupabase()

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
