// src/app/api/content/generate-reel/status/route.ts
//
// GET ?item_id=X
// Returns { status, job_id, video_url, fal_status } for n8n WF-REEL-POLL.
//
// Belt-and-braces: if fal reports COMPLETED but reel-complete webhook hasn't fired
// (fal sometimes drops callbacks), this endpoint triggers reel-complete inline so
// the item doesn't get stuck in 'generating'.

import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { fal } from '@fal-ai/client'
import { SEEDANCE_REEL_MODEL } from '@/lib/model-router'

export const runtime = 'nodejs'

fal.config({ credentials: process.env.FAL_API_KEY! })

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const item_id = searchParams.get('item_id')?.trim().slice(0, 36)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id required' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: item } = await supabase
    .from('content_items')
    .select('id, client_id, status, video_url, video_job_id')
    .eq('id', item_id)
    .single()

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 })
  }

  // Already past generating — nothing to poll
  if (item.status !== 'generating' || !item.video_job_id) {
    return NextResponse.json({
      item_id,
      status: item.status,
      job_id: item.video_job_id || null,
      video_url: item.video_url || null,
      fal_status: item.status === 'generating' ? 'no_job_id' : 'done',
    })
  }

  // Check fal queue status
  let falStatus = 'PENDING'
  let falVideoUrl: string | null = null

  try {
    const status = await fal.queue.status(SEEDANCE_REEL_MODEL as any, {
      requestId: item.video_job_id,
      logs: false,
    }) as any
    falStatus = status?.status || 'UNKNOWN'

    if (falStatus === 'COMPLETED') {
      const result = await fal.queue.result(SEEDANCE_REEL_MODEL as any, {
        requestId: item.video_job_id,
      }) as any
      falVideoUrl =
        result?.data?.video?.url ||
        result?.video?.url ||
        result?.data?.video_url ||
        null
    }
  } catch (err: any) {
    console.error('[reel-status] fal poll error:', err.message)
    // Treat as pending — transient errors
    return NextResponse.json({
      item_id,
      status: item.status,
      job_id: item.video_job_id,
      video_url: null,
      fal_status: 'POLL_ERROR',
    })
  }

  // If completed and we have a URL, fire reel-complete inline (webhook may have been missed)
  if (falStatus === 'COMPLETED' && falVideoUrl) {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
    try {
      await fetch(`${appUrl}/api/webhooks/reel-complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({
          item_id,
          job_id: item.video_job_id,
          video_url: falVideoUrl,
        }),
      })
    } catch (err: any) {
      console.error('[reel-status] inline reel-complete failed:', err.message)
    }
  }

  if (falStatus === 'FAILED') {
    await supabase
      .from('content_items')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', item_id)
  }

  return NextResponse.json({
    item_id,
    status: item.status,
    job_id: item.video_job_id,
    video_url: falVideoUrl,
    fal_status: falStatus,
  })
}
