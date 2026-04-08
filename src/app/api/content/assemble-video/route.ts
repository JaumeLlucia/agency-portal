// src/app/api/content/assemble-video
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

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

/**
 * POST /api/content/assemble-video
 *
 * Stores the assembly manifest (clips + voiceover + metadata) in the DB,
 * then fires a webhook to n8n which runs the Remotion render on Railway.
 *
 * Remotion cannot run on Vercel (serverless timeout + memory limits).
 * The n8n workflow runs `npx remotion render` on a Railway container.
 *
 * Body:
 * {
 *   client_id, item_id,
 *   clips: [{ order, url, duration }],
 *   voiceover_url,
 *   shots: [{ order, text_overlay }],
 *   caption, hashtags,
 *   platform
 * }
 */
export async function POST(req: NextRequest) {
  const body = await req.json()

  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const item_id      = String(body.item_id || '').trim().slice(0, 36)
  const clips        = Array.isArray(body.clips) ? body.clips.slice(0, 10) : []
  const voiceover_url = String(body.voiceover_url || '').trim().slice(0, 500)
  const shots        = Array.isArray(body.shots) ? body.shots.slice(0, 10) : []
  const caption      = String(body.caption || '').trim().slice(0, 2200)
  const hashtags     = Array.isArray(body.hashtags) ? body.hashtags.slice(0, 30) : []
  const platform     = String(body.platform || 'instagram').trim().slice(0, 20)

  if (!client_id || !item_id || clips.length === 0) {
    return NextResponse.json({ error: 'client_id, item_id, and clips are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Build the assembly manifest — stored in DB so n8n/Remotion can read it
  const manifest = {
    item_id,
    client_id,
    clips,          // [{ order, url, duration }]
    voiceover_url,
    shots,          // [{ order, text_overlay }] — for subtitle/overlay rendering
    platform,
    aspect_ratio: '9:16',
    fps: 30,
  }

  // Store manifest and update content item
  const { error: updateError } = await supabase
    .from('content_items')
    .update({
      caption,
      hashtags,
      assembly_manifest: manifest,
      status: 'assembling',
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  // Log the assembly job
  await supabase.from('generation_jobs').insert({
    client_id,
    item_id,
    job_type: 'video_assembly',
    model: 'remotion',
    status: 'queued',
    triggered_by: 'operator',
    created_at: new Date().toISOString(),
  })

  // Fire n8n webhook to trigger Remotion render on Railway
  const n8nWebhookUrl = process.env.N8N_VIDEO_ASSEMBLY_WEBHOOK
  if (n8nWebhookUrl) {
    try {
      await fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({ item_id, client_id, manifest }),
      })
    } catch (err) {
      // Non-fatal — job is queued in DB, n8n can poll for it
      console.error('n8n webhook failed:', err)
    }
  }

  return NextResponse.json({
    success: true,
    job_id: item_id,
    status: 'assembling',
    message: 'Assembly job queued. Final MP4 will be ready in ~2–5 minutes.',
  })
}