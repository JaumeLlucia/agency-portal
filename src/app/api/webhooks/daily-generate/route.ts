import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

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

/**
 * POST /api/webhooks/daily-generate
 *
 * Called by n8n at 08:00 every day. Fast dispatcher — must respond in < 5s.
 * Finds calendar items due today (status = 'scheduled') and marks them as
 * 'pending_generation' so the operator sees them in the review queue.
 * Actual AI generation is triggered by the operator via the dashboard.
 */
export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date()
  todayEnd.setHours(23, 59, 59, 999)

  // Find items due today that are still waiting to be generated
  const { data: dueItems, error } = await supabase
    .from('content_items')
    .select('id, client_id, platform, content_type')
    .eq('status', 'scheduled')
    .gte('scheduled_at', todayStart.toISOString())
    .lte('scheduled_at', todayEnd.toISOString())
    .limit(50)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!dueItems || dueItems.length === 0) {
    return NextResponse.json({ success: true, items_queued: 0, message: 'No items due today' })
  }

  // Mark all due items as pending_generation — operator sees them in the queue
  const ids = dueItems.map((item) => item.id)
  const { error: updateError } = await supabase
    .from('content_items')
    .update({ status: 'pending_generation', updated_at: new Date().toISOString() })
    .in('id', ids)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  // Create a daily notification for the operator dashboard
  try {
    await supabase.from('operator_notifications').insert({
      type: 'daily_queue_ready',
      message: `${dueItems.length} item${dueItems.length !== 1 ? 's' : ''} ready for generation today`,
      data: { date: todayStart.toISOString().slice(0, 10), item_ids: ids },
      read: false,
      created_at: new Date().toISOString(),
    })
  } catch { /* non-critical */ }

  return NextResponse.json({ success: true, items_queued: dueItems.length })
}
