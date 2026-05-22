/**
 * POST /api/content/assemble-video
 *
 * Accepts { item_id } and fetches everything else from the DB.
 * Can also accept overrides { clips, voiceover_url, shots, caption, hashtags }
 * for the manual "Assemble final video" button in the UI.
 *
 * 1. Fetches the full content_item + existing assembly_manifest from DB
 * 2. Builds a complete manifest (clips + voiceover + music + sfx)
 * 3. Stores it in assembly_manifest, sets status = 'assembling'
 * 4. Fires webhook to n8n Digital Ocean → WF-VIDEO-ASSEMBLE
 *    n8n downloads clips, runs FFmpeg, uploads to Supabase Storage,
 *    then calls /api/webhooks/video-assembly-complete which sets status = 'in_review'
 */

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
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

function parseJson(raw: any): Record<string, any> {
  if (!raw) return {}
  if (typeof raw === 'string') { try { return JSON.parse(raw) } catch { return {} } }
  return raw
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const item_id = String(body.item_id || '').trim().slice(0, 36)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch the full content item from DB
  const { data: item, error: fetchError } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .single()

  if (fetchError || !item) {
    return NextResponse.json({ error: 'Content item not found' }, { status: 404 })
  }

  const client_id      = item.client_id
  const existingManifest = parseJson(item.assembly_manifest)
  const meta           = parseJson(item.metadata)

  // Resolve clips — request body overrides (manual trigger), else DB
  const clips: Array<{ order: number; url: string; duration_seconds: number }> =
    Array.isArray(body.clips) ? body.clips :
    Array.isArray(existingManifest.clips) ? existingManifest.clips : []

  if (clips.length === 0) {
    return NextResponse.json({
      error: 'No clips available for assembly. Generate video clips first.',
    }, { status: 400 })
  }

  // Resolve voiceover — body override → DB column → existing manifest
  const voiceover_url: string =
    body.voiceover_url ||
    item.voiceover_url ||
    existingManifest.voiceover_url ||
    ''

  // Resolve music / sfx from existing manifest (set by generate-music / generate-sfx routes)
  const music_url: string  = existingManifest.music_url  || ''
  const sfx_urls:  string[] = Array.isArray(existingManifest.sfx_urls) ? existingManifest.sfx_urls : []

  // Shots provide text_overlay data for subtitle rendering (optional)
  const shots: any[] =
    Array.isArray(body.shots) ? body.shots :
    Array.isArray(meta.shots) ? meta.shots : []

  const caption   = (body.caption   || item.caption   || '').toString().trim()
  const hashtags  = Array.isArray(body.hashtags)  ? body.hashtags  :
                    Array.isArray(item.hashtags)   ? item.hashtags  : []
  const platform  = body.platform || item.platform || 'instagram'

  // Assembler: 'remotion' (default — professional) or 'ffmpeg-draft' (fast fallback)
  const assembler = body.assembler === 'ffmpeg-draft' ? 'ffmpeg-draft' : 'remotion'

  // Fetch brand profile for Remotion visual enrichment
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('primary_color, visual_style')
    .eq('client_id', client_id)
    .single()

  // Fetch logo asset (is_default=true, tags includes 'logo' or just is_default)
  const { data: logoAssets } = await supabase
    .from('brand_image_assets')
    .select('url')
    .eq('client_id', client_id)
    .eq('is_default', true)
    .limit(1)

  const logoUrl: string = (logoAssets && logoAssets.length > 0) ? logoAssets[0].url : ''
  const brandPrimaryColor: string = (brand as any)?.primary_color || ''

  // Build text_overlays array for Remotion subtitle rendering
  const textOverlays = shots
    .filter((s: any) => s.text_overlay)
    .map((s: any) => ({ order: s.order, text: s.text_overlay }))

  // visual_continuity_anchor for context (stored in manifest for debugging)
  const visualContinuityAnchor: string = meta.visual_continuity_anchor || existingManifest.visual_continuity_anchor || ''

  // Build the assembly manifest passed to n8n / Remotion / FFmpeg
  const manifest = {
    item_id,
    client_id,
    clips:                   clips.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)),
    voiceover_url,
    music_url,
    sfx_urls,
    shots,
    text_overlays:           textOverlays,
    logo_url:                logoUrl,
    brand_primary_color:     brandPrimaryColor,
    transition_type:         'crossfade',
    audio_ducking:           true,
    assembler,
    visual_continuity_anchor: visualContinuityAnchor,
    platform,
    aspect_ratio:            '9:16',
    fps:                     30,
  }

  // Persist manifest + update caption/hashtags + mark as assembling
  const { error: updateError } = await supabase
    .from('content_items')
    .update({
      caption:          caption || item.caption,
      hashtags:         hashtags.length > 0 ? hashtags : item.hashtags,
      assembly_manifest: manifest,
      assembler,
      status:           'assembling',
      updated_at:       new Date().toISOString(),
    })
    .eq('id', item_id)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  // Log the assembly job
  void supabase.from('generation_jobs').insert({
    client_id,
    item_id,
    job_type:     'video_assembly',
    model:        assembler === 'remotion' ? 'remotion' : 'ffmpeg',
    status:       'queued',
    triggered_by: body.triggered_by || 'operator',
    created_at:   new Date().toISOString(),
  })

  // Fire webhook to n8n Digital Ocean (WF-VIDEO-ASSEMBLE)
  // N8N_VIDEO_ASSEMBLY_WEBHOOK = http://144.126.238.132:5678/webhook/video-assembly
  const n8nWebhookUrl = process.env.N8N_VIDEO_ASSEMBLY_WEBHOOK
  if (n8nWebhookUrl) {
    try {
      const webhookRes = await fetch(n8nWebhookUrl, {
        method:  'POST',
        headers: {
          'Content-Type':      'application/json',
          'x-webhook-secret':  process.env.WEBHOOK_SECRET || '',
        },
        body: JSON.stringify({ item_id, client_id, manifest }),
      })
      if (!webhookRes.ok) {
        const txt = await webhookRes.text().catch(() => '')
        console.error(`assemble-video: n8n webhook ${webhookRes.status}: ${txt.slice(0, 200)}`)
      }
    } catch (err: any) {
      console.error('assemble-video: n8n webhook error:', err.message)
      // Non-fatal — job is queued in DB; n8n can poll for assembling items
    }
  } else {
    console.warn('assemble-video: N8N_VIDEO_ASSEMBLY_WEBHOOK not set — assembly queued in DB only')
  }

  return NextResponse.json({
    success:      true,
    job_id:       item_id,
    status:       'assembling',
    message:      'Assembly queued. Final MP4 will be ready in ~2–5 minutes.',
    clips_count:  clips.length,
    has_voiceover: !!voiceover_url,
    has_music:     !!music_url,
  })
}
