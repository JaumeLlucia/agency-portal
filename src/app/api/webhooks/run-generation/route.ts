/**
 * POST /api/webhooks/run-generation
 *
 * Replaces WF-03's daily polling pattern. Called immediately when a brief is
 * approved. Body: { item_id: string }.
 *
 * Strategy:
 *   1. If N8N_RUN_GENERATION_WEBHOOK env var is set, forward to n8n's WF-GEN
 *      (which orchestrates WF-04/05/06/07 in parallel). This is the production
 *      path.
 *   2. If n8n isn't configured (dev / fallback), run the appropriate
 *      generation endpoints directly. Note: carousels/reels will likely
 *      exceed Vercel's 60s function timeout via direct mode — n8n is
 *      strongly preferred in production.
 *
 * Auth: x-webhook-secret header. Returns 200 immediately; generation runs
 * fire-and-forget so the caller (approve-brief) doesn't block the user.
 *
 * THESIS NOTE: Removing WF-03's daily poll closes the latency gap from
 * "~24h" to "~90s" between brief approval and rendered content arriving in
 * the operator queue. This is the critical UX shift.
 */

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

export const maxDuration = 60

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  if (!incoming) return false
  try {
    const a = Buffer.from(incoming)
    const b = Buffer.from(secret)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  console.log('[run-generation] received request')

  if (!verifyWebhookSecret(req)) {
    console.error('[run-generation] unauthorized — check WEBHOOK_SECRET env var')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const item_id = String(body.item_id || '').trim().slice(0, 36)
  if (!item_id) {
    return NextResponse.json({ error: 'item_id required' }, { status: 400 })
  }

  console.log(`[run-generation] processing item ${item_id}`)

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: item, error: fetchError } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .maybeSingle()

  if (fetchError) {
    console.error('[run-generation] DB fetch error:', fetchError.message)
    return NextResponse.json({ error: fetchError.message }, { status: 500 })
  }

  if (!item) {
    console.error(`[run-generation] item ${item_id} not found`)
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  console.log(`[run-generation] item status=${item.status} type=${item.content_type} platform=${item.platform}`)

  // Idempotency — only run if pending_generation.
  if (item.status !== 'pending_generation') {
    console.log(`[run-generation] skipping — already at ${item.status}`)
    return NextResponse.json({
      ok: true,
      item_id,
      status: item.status,
      message: `Skipped (status=${item.status})`,
    })
  }

  const n8nWebhook = process.env.N8N_RUN_GENERATION_WEBHOOK?.trim()

  // Mark as generating immediately so duplicate webhooks become no-ops
  const { error: updateError } = await supabase
    .from('content_items')
    .update({ status: 'generating', updated_at: new Date().toISOString() })
    .eq('id', item_id)

  if (updateError) {
    console.error('[run-generation] failed to update status to generating:', updateError.message)
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  console.log(`[run-generation] item ${item_id} set to generating, dispatching to ${n8nWebhook ? 'n8n' : 'direct'}`)

  if (n8nWebhook) {
    triggerN8N(n8nWebhook, item).catch((err) => {
      console.error('[run-generation] n8n trigger failed:', err.message)
    })
    return NextResponse.json({ ok: true, item_id, dispatched_to: 'n8n' })
  }

  runDirect(item)

  return NextResponse.json({ ok: true, item_id, dispatched_to: 'direct' })
}

async function triggerN8N(webhookUrl: string, item: any): Promise<void> {
  const secret = process.env.WEBHOOK_SECRET || ''
  await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': secret,
    },
    body: JSON.stringify({
      item_id: item.id,
      client_id: item.client_id,
      content_type: item.content_type,
      platform: item.platform,
      pillar: item.pillar,
      direction: item.direction,
      title: item.title,
    }),
  })
}

/**
 * Fire-and-forget dispatch to the appropriate generation endpoint.
 *
 * Each generation route (generate, generate-carousel) runs as its own
 * independent Vercel function with its own 60s window, so we must NOT
 * await them here. Awaiting sequentially (Claude ~30s + fal.ai ~30s)
 * exceeds the run-generation function's own maxDuration and leaves items
 * permanently stuck at 'generating'.
 *
 * generate/generate-carousel set status='in_review' themselves.
 * generate also chains generate-image internally when auto_image=true.
 */
function runDirect(item: any): void {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''
  const headers = { 'Content-Type': 'application/json', 'x-webhook-secret': secret }
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const markFailed = (msg: string) => {
    console.error(`[runDirect] ${msg}`)
    supabase.from('content_items').update({
      status: 'failed',
      revision_notes: msg.slice(0, 500),
      updated_at: new Date().toISOString(),
    }).eq('id', item.id).then(() => {}).catch(() => {})
  }

  if (item.content_type === 'carousel') {
    console.log(`[runDirect] firing carousel for ${item.id}`)
    // generate-carousel sets status='in_review' itself after completing all slides
    fetch(`${appUrl}/api/content/generate-carousel`, {
      method: 'POST', headers,
      body: JSON.stringify({
        client_id: item.client_id,
        item_id: item.id,
        platform: item.platform,
        pillar: item.pillar,
        direction: item.direction,
        triggered_by: 'webhook',
      }),
    }).then(async res => {
      if (!res.ok) {
        const d: any = await res.json().catch(() => ({}))
        markFailed(`carousel failed (${res.status}): ${d?.error || 'unknown'}`)
      } else {
        console.log(`[runDirect] carousel ${item.id} dispatched ok`)
      }
    }).catch(err => markFailed(`carousel network error: ${err.message}`))

  } else if (item.content_type === 'reel' || item.content_type === 'video') {
    console.log(`[runDirect] firing reel/script for ${item.id}`)
    // generate sets status='in_review' for reels when called with item_id
    fetch(`${appUrl}/api/content/generate`, {
      method: 'POST', headers,
      body: JSON.stringify({
        client_id: item.client_id,
        item_id: item.id,
        platform: item.platform,
        content_type: item.content_type,
        pillar: item.pillar,
        direction: item.direction,
        triggered_by: 'webhook',
      }),
    }).then(async res => {
      if (!res.ok) {
        const d: any = await res.json().catch(() => ({}))
        markFailed(`reel generation failed (${res.status}): ${d?.error || 'unknown'}`)
      } else {
        console.log(`[runDirect] reel ${item.id} dispatched ok`)
      }
    }).catch(err => markFailed(`reel network error: ${err.message}`))

  } else {
    // post / story: generate sets status='in_review' and fires generate-image internally
    console.log(`[runDirect] firing post/story for ${item.id}`)
    fetch(`${appUrl}/api/content/generate`, {
      method: 'POST', headers,
      body: JSON.stringify({
        client_id: item.client_id,
        item_id: item.id,
        platform: item.platform,
        content_type: item.content_type,
        pillar: item.pillar,
        direction: item.direction,
        triggered_by: 'webhook',
        auto_image: true,  // tells generate to chain generate-image internally
      }),
    }).then(async res => {
      if (!res.ok) {
        const d: any = await res.json().catch(() => ({}))
        markFailed(`post generation failed (${res.status}): ${d?.error || 'unknown'}`)
      } else {
        console.log(`[runDirect] post ${item.id} dispatched ok`)
      }
    }).catch(err => markFailed(`post network error: ${err.message}`))
  }
}
