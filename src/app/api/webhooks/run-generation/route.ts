/**
 * POST /api/webhooks/run-generation
 *
 * Called immediately when a brief is approved. Body: { item_id: string }.
 *
 * Strategy:
 *   1. If N8N_RUN_GENERATION_WEBHOOK is set, forward to n8n WF-GEN (awaited,
 *      with a 10s timeout). n8n has no serverless timeout so it handles
 *      long-running work (carousels, reels, multi-step chains).
 *   2. If n8n isn't reachable or not configured, fall through to the direct
 *      path which runs Claude + fal.ai sequentially inside this function's
 *      60s window. Carousels are NOT supported in direct mode (they exceed
 *      60s) — they require n8n.
 *
 * IMPORTANT: All async work (triggerN8N + runDirect) is AWAITED before this
 * function returns. Never use fire-and-forget here — Vercel freezes the
 * container the moment the response is sent, killing any pending promises.
 */

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

// run-generation calls generate-script directly on the reel path when n8n
// isn't reachable. generate-script can take up to 110s for large brand profiles.
export const maxDuration = 120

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

  // Mark as generating immediately so duplicate webhooks become no-ops.
  const { error: updateError } = await supabase
    .from('content_items')
    .update({ status: 'generating', updated_at: new Date().toISOString() })
    .eq('id', item_id)

  if (updateError) {
    console.error('[run-generation] failed to update status to generating:', updateError.message)
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  const n8nWebhook = process.env.N8N_RUN_GENERATION_WEBHOOK?.trim()
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''

  if (n8nWebhook) {
    console.log(`[run-generation] item ${item_id} set to generating, dispatching to n8n`)
    try {
      // MUST await — Vercel freezes the container on return, killing any
      // pending promises. Awaiting ensures the HTTP call to n8n is fully
      // sent before we return 200.
      await triggerN8N(n8nWebhook, item)
      console.log(`[run-generation] n8n webhook sent for ${item_id}`)
      return NextResponse.json({ ok: true, item_id, dispatched_to: 'n8n' })
    } catch (err: any) {
      console.error(`[run-generation] n8n trigger failed (${err.message}), falling back to direct`)
      // Fall through to direct path below
    }
  } else {
    console.log(`[run-generation] item ${item_id} set to generating, dispatching to direct`)
  }

  // Direct path: run generation synchronously within this function's 60s window.
  // Carousels cannot run this way — they require n8n.
  const directError = await runDirect(item, appUrl, secret)
  if (directError) {
    return NextResponse.json({ error: directError }, { status: 500 })
  }

  return NextResponse.json({ ok: true, item_id, dispatched_to: 'direct' })
}

/**
 * Sends the webhook payload to n8n. Throws on any network/timeout error.
 * Has a 10s timeout — n8n should acknowledge the webhook instantly.
 */
async function triggerN8N(webhookUrl: string, item: any): Promise<void> {
  const secret = process.env.WEBHOOK_SECRET || ''
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 10_000)
  try {
    const res = await fetch(webhookUrl, {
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
        tier: item.generation_tier || 'production',
      }),
      signal: ctrl.signal,
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`n8n returned ${res.status}: ${text.slice(0, 200)}`)
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Direct generation fallback (no n8n). All calls are awaited — no
 * fire-and-forget — so generation completes within this function's 60s window.
 *
 * Carousels cannot be handled here (they take >60s). Set N8N_RUN_GENERATION_WEBHOOK
 * to support carousels.
 *
 * Returns an error string on failure, null on success.
 */
async function runDirect(item: any, appUrl: string, secret: string): Promise<string | null> {
  const headers = { 'Content-Type': 'application/json', 'x-webhook-secret': secret }
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const markFailed = async (msg: string) => {
    console.error(`[runDirect] ${msg}`)
    await db.from('content_items').update({
      status: 'failed',
      revision_notes: msg.slice(0, 500),
      updated_at: new Date().toISOString(),
    }).eq('id', item.id)
  }

  if (item.content_type === 'carousel') {
    const msg = 'Carousel generation requires n8n (exceeds 60s direct limit). Set N8N_RUN_GENERATION_WEBHOOK.'
    await markFailed(msg)
    return msg
  }

  // ── Reel / Video: generate-script produces shots[].spoken_line (clean voiceover source).
  // The generic /generate endpoint returns script.body which is a production script full of
  // camera directions and timestamps — never use it for reels.
  if (item.content_type === 'reel' || item.content_type === 'video') {
    console.log(`[runDirect] reel detected — calling generate-script for item ${item.id}`)
    let scriptData: any = {}
    try {
      const scriptRes = await fetch(`${appUrl}/api/content/generate-script`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          client_id: item.client_id,
          item_id: item.id,
          platform: item.platform,
          pillar: item.pillar,
          direction: item.direction,
          tier: item.generation_tier || 'production',
          triggered_by: 'webhook',
        }),
      })
      if (!scriptRes.ok) {
        const d: any = await scriptRes.json().catch(() => ({}))
        const msg = `Script generation failed (${scriptRes.status}): ${d?.error || 'unknown'}`
        await markFailed(msg)
        return msg
      }
      scriptData = await scriptRes.json().catch(() => ({}))
      console.log(`[runDirect] script generated for ${item.id}, shots=${scriptData.shots?.length || 0}`)
    } catch (err: any) {
      const msg = `Script generation error: ${err.message}`
      await markFailed(msg)
      return msg
    }

    // Set status to script_review — operator reviews spoken lines and clicks
    // "Generate voiceover" from the dashboard before Kling clips are queued.
    await db.from('content_items').update({
      status: 'script_review',
      updated_at: new Date().toISOString(),
    }).eq('id', item.id)

    return null
  }

  // ── Post / Story: generate caption + image via the generic endpoint ────────
  // Step 1: Generate caption. Pass auto_image=false — we call generate-image in step 2.
  let imagePrompt = ''
  let referenceImageIds: string[] = []
  try {
    console.log(`[runDirect] calling generate for item ${item.id}`)
    const genRes = await fetch(`${appUrl}/api/content/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        client_id: item.client_id,
        item_id: item.id,
        platform: item.platform,
        content_type: item.content_type,
        pillar: item.pillar,
        direction: item.direction,
        triggered_by: 'webhook',
        auto_image: false,
      }),
    })

    if (!genRes.ok) {
      const d: any = await genRes.json().catch(() => ({}))
      const msg = `Caption generation failed (${genRes.status}): ${d?.error || 'unknown'}`
      await markFailed(msg)
      return msg
    }

    const genData: any = await genRes.json().catch(() => ({}))
    imagePrompt = genData.image_prompt || ''
    referenceImageIds = Array.isArray(genData.reference_image_ids) ? genData.reference_image_ids : []
    console.log(`[runDirect] caption generated for ${item.id}, image_prompt=${imagePrompt ? 'yes' : 'none'} refs=${referenceImageIds.length}`)
  } catch (err: any) {
    const msg = `Caption generation error: ${err.message}`
    await markFailed(msg)
    return msg
  }

  // Step 2: Generate image (non-critical — item is already in_review with caption).
  if (imagePrompt) {
    try {
      console.log(`[runDirect] calling generate-image for item ${item.id}`)
      await fetch(`${appUrl}/api/content/generate-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          client_id: item.client_id,
          item_id: item.id,
          prompt: imagePrompt,
          platform: item.platform,
          content_type: item.content_type,
          triggered_by: 'webhook',
          reference_image_ids: referenceImageIds,
        }),
      })
      console.log(`[runDirect] image generated for ${item.id}`)
    } catch (err: any) {
      // Image failure is non-critical. Item is already in_review with caption.
      console.error(`[runDirect] image generation failed (non-critical): ${err.message}`)
    }
  }

  return null
}
