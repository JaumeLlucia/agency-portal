/**
 * POST /api/calendars/reject
 *
 * Removes a draft calendar topic. The slot remains empty and the
 * operator can add a replacement manually via the content editor.
 *
 * Only deletes items with status 'draft' to prevent accidental removal
 * of content that is already in review or approved.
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
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  let client_id = ''
  let item_id = ''
  let month = ''

  const contentType = req.headers.get('content-type') || ''
  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const form = await req.formData()
    client_id = String(form.get('client_id') || '').trim()
    item_id = String(form.get('item_id') || '').trim()
    month = String(form.get('month') || '').trim()
  } else {
    const body = await req.json().catch(() => ({}))
    client_id = String(body.client_id || '').trim()
    item_id = String(body.item_id || '').trim()
    month = String(body.month || '').trim()
  }

  if (!item_id || !client_id) {
    return NextResponse.json({ error: 'item_id and client_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { error } = await supabase
    .from('content_items')
    .delete()
    .eq('id', item_id)
    .eq('client_id', client_id)
    .eq('status', 'draft')  // Safety: only delete draft topics, never approved/published content

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const referer = req.headers.get('referer') || `/clients/${client_id}/calendar?month=${month}`
  return NextResponse.redirect(referer, { status: 303 })
}
