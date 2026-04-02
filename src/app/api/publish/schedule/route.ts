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

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  // Fetch all approved items due to publish — include platforms[] for multi-platform support
  const { data: items, error } = await supabase
    .from('content_items')
    .select('id, platform, platforms')
    .eq('status', 'approved')
    .lte('scheduled_at', new Date().toISOString())
    .limit(20)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!items || items.length === 0) {
    return NextResponse.json({ published: 0 })
  }

  const PUBLISH_ROUTES: Record<string, string> = {
    instagram: `${appUrl}/api/publish/instagram`,
    linkedin:  `${appUrl}/api/publish/linkedin`,
    tiktok:    `${appUrl}/api/publish/tiktok`,
    facebook:  `${appUrl}/api/publish/facebook`,
  }

  let published = 0
  let failed = 0

  // For each item, publish to all platforms in platforms[] (or fallback to primary platform)
  await Promise.allSettled(
    items.map(async (item) => {
      const targetPlatforms: string[] = (Array.isArray(item.platforms) && item.platforms.length > 0)
        ? item.platforms
        : [item.platform]

      let primarySuccess = false

      // Publish to each platform — primary platform marks the item as published
      for (const platform of targetPlatforms) {
        const endpoint = PUBLISH_ROUTES[platform]
        if (!endpoint) continue

        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_id: item.id, platform }),
          })

          if (res.ok) {
            if (platform === item.platform) primarySuccess = true
          } else {
            const data = await res.json()
            console.error(`Publish failed for item ${item.id} on ${platform}:`, data.error)
          }
        } catch (err: any) {
          console.error(`Publish error for item ${item.id} on ${platform}:`, err.message)
        }
      }

      if (primarySuccess) {
        published++
      } else {
        failed++
        await supabase
          .from('content_items')
          .update({ status: 'revision_requested', revision_notes: 'Publish failed — check platform credentials' })
          .eq('id', item.id)
      }
    })
  )

  return NextResponse.json({ published, failed })
}