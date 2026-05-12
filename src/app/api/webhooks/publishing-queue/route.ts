/**
 * POST /api/webhooks/publishing-queue
 *
 * Called by n8n every 15 minutes. Finds content_items that are:
 * - status = 'approved'
 * - scheduled_at IS NOT NULL
 * - scheduled_at <= NOW()
 *
 * For each due item, calls the appropriate publish route based on platform.
 * Returns { published: N, failed: N }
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

const PUBLISH_ROUTES: Record<string, string> = {
  instagram: '/api/publish/instagram',
  linkedin: '/api/publish/linkedin',
  tiktok: '/api/publish/tiktok',
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')

  // Find all approved items whose scheduled time has passed
  const { data: dueItems, error } = await supabase
    .from('content_items')
    .select('id, client_id, platform, caption, hashtags, image_url, metadata')
    .eq('status', 'approved')
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', new Date().toISOString())
    .limit(20)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!dueItems || dueItems.length === 0) {
    return NextResponse.json({ success: true, published: 0, failed: 0, message: 'No items due' })
  }

  const results = await Promise.allSettled(
    dueItems.map(async (item) => {
      const publishRoute = PUBLISH_ROUTES[item.platform]
      if (!publishRoute) {
        // Platform not yet supported — mark as skipped to avoid infinite retries
        await supabase
          .from('content_items')
          .update({ status: 'publish_failed', updated_at: new Date().toISOString() })
          .eq('id', item.id)
        throw new Error(`No publish route for platform: ${item.platform}`)
      }

      const res = await fetch(`${appUrl}${publishRoute}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({ item_id: item.id, client_id: item.client_id }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        await supabase
          .from('content_items')
          .update({
            status: 'publish_failed',
            revision_notes: `Publish failed: ${data.error || res.statusText}`,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
        throw new Error(data.error || `HTTP ${res.status}`)
      }

      return item.id
    })
  )

  const published = results.filter((r) => r.status === 'fulfilled').length
  const failed = results.filter((r) => r.status === 'rejected').length

  return NextResponse.json({ success: true, published, failed, total_due: dueItems.length })
}
