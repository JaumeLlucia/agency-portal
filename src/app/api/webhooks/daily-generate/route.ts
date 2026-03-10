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
  if (!secret) return false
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
 * Called by n8n Workflow 2 (Daily Content Generation) at 08:00.
 * Finds all approved calendar items due today and triggers content generation for each.
 * Generated content is saved with status='in_review' for operator review.
 */
export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  // Find items due today that are in approved calendars (status = 'scheduled')
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date()
  todayEnd.setHours(23, 59, 59, 999)

  const { data: dueItems, error } = await supabase
    .from('content_items')
    .select(`
      id, client_id, platform, content_type, pillar, direction,
      clients(name, tier)
    `)
    .eq('status', 'scheduled')
    .gte('scheduled_at', todayStart.toISOString())
    .lte('scheduled_at', todayEnd.toISOString())
    .limit(50)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!dueItems || dueItems.length === 0) {
    return NextResponse.json({ generated: 0, message: 'No items due today' })
  }

  // Generate content for each due item in parallel (batch of 10 max)
  const batch = dueItems.slice(0, 10)

  const results = await Promise.allSettled(
    batch.map(async (item) => {
      const res = await fetch(`${appUrl}/api/content/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({
          item_id: item.id,
          client_id: item.client_id,
          platform: item.platform,
          content_type: item.content_type,
          pillar: item.pillar,
          direction: item.direction,
          trigger: 'n8n_daily',
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        // Mark as failed so operator can see it
        await supabase
          .from('content_items')
          .update({
            status: 'failed',
            revision_notes: `Auto-generation failed: ${data.error}`,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
        throw new Error(data.error)
      }

      return item.id
    })
  )

  const generated = results.filter(r => r.status === 'fulfilled').length
  const failed = results.filter(r => r.status === 'rejected').length

  return NextResponse.json({
    generated,
    failed,
    total_due: dueItems.length,
    processed: batch.length,
  })
}