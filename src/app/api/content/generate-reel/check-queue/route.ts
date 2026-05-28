// src/app/api/content/generate-reel/check-queue/route.ts
//
// Called by WF-REEL-POLL every 60s.
// Fetches all content_items with status='generating' AND video_job_id IS NOT NULL,
// then calls the reel-complete webhook for any that fal reports as COMPLETED.
// Returns a summary so n8n can log what happened.

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { timingSafeEqual } from 'crypto'
import { SEEDANCE_REEL_MODEL } from '@/lib/model-router'

export const runtime = 'nodejs'
export const maxDuration = 55

fal.config({ credentials: process.env.FAL_API_KEY! })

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
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  // Fetch all generating reels
  const { data: items } = await supabase
    .from('content_items')
    .select('id, client_id, video_job_id')
    .eq('status', 'generating')
    .eq('content_type', 'reel')
    .not('video_job_id', 'is', null)
    .limit(20) // safety cap — shouldn't have more than this in flight

  if (!items || items.length === 0) {
    return NextResponse.json({ checked: 0, completed: [], failed: [], pending: [] })
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''

  const completed: string[] = []
  const failed: string[]    = []
  const pending: string[]   = []

  await Promise.allSettled(items.map(async (item) => {
    try {
      const status = await fal.queue.status(SEEDANCE_REEL_MODEL as any, {
        requestId: item.video_job_id,
        logs: false,
      }) as any

      const falStatus: string = status?.status || 'UNKNOWN'

      if (falStatus === 'COMPLETED') {
        const result = await fal.queue.result(SEEDANCE_REEL_MODEL as any, {
          requestId: item.video_job_id,
        }) as any

        const videoUrl: string =
          result?.data?.video?.url ||
          result?.video?.url ||
          result?.data?.video_url ||
          ''

        if (videoUrl) {
          await fetch(`${appUrl}/api/webhooks/reel-complete`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-webhook-secret': secret,
            },
            body: JSON.stringify({
              item_id:   item.id,
              job_id:    item.video_job_id,
              video_url: videoUrl,
            }),
          })
          completed.push(item.id)
        } else {
          pending.push(item.id)
        }
      } else if (falStatus === 'FAILED') {
        await supabase
          .from('content_items')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', item.id)
        failed.push(item.id)
      } else {
        pending.push(item.id)
      }
    } catch (err: any) {
      console.error(`[check-queue] poll error for ${item.id}:`, err.message)
      pending.push(item.id) // treat poll errors as still pending
    }
  }))

  return NextResponse.json({
    checked:   items.length,
    completed,
    failed,
    pending,
  })
}
