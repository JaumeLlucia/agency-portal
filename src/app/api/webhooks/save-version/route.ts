/**
 * POST /api/webhooks/save-version
 *
 * Called by WF-11 Revision Handler before regenerating content.
 * Saves a snapshot of the current content_item to content_versions for
 * version history, rollback capability, and A/B testing comparison.
 *
 * Body: {
 *   item_id: string,
 *   caption?: string,
 *   image_url?: string,
 *   hashtags?: string[],
 *   image_prompt?: string,
 *   version_note?: string
 * }
 * Returns: { version_id, item_id, version_number }
 *
 * THESIS NOTE: Version history demonstrates that the AI system can iterate on
 * content with feedback, maintaining a full audit trail of changes.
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

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))
  const { item_id, caption, image_url, hashtags, image_prompt, version_note } = body

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // If no fields provided, fetch from content_items
  let snapshotCaption = caption
  let snapshotImageUrl = image_url
  let snapshotHashtags = hashtags
  let snapshotImagePrompt = image_prompt

  if (!caption && !image_url) {
    const { data: item } = await supabase
      .from('content_items')
      .select('caption, image_url, hashtags, image_prompt')
      .eq('id', item_id)
      .single()

    if (item) {
      snapshotCaption = item.caption
      snapshotImageUrl = item.image_url
      snapshotHashtags = item.hashtags
      snapshotImagePrompt = item.image_prompt
    }
  }

  // Get the current max version number for this item
  const { data: existingVersions } = await supabase
    .from('content_versions')
    .select('version_number')
    .eq('item_id', item_id)
    .order('version_number', { ascending: false })
    .limit(1)

  const nextVersion = (existingVersions?.[0]?.version_number || 0) + 1

  const { data: versionData, error } = await supabase
    .from('content_versions')
    .insert({
      item_id,
      version_number: nextVersion,
      caption: snapshotCaption || null,
      image_url: snapshotImageUrl || null,
      hashtags: Array.isArray(snapshotHashtags) ? snapshotHashtags : null,
      image_prompt: snapshotImagePrompt || null,
      version_note: version_note || `Version ${nextVersion}`,
      created_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    version_id: versionData?.id,
    item_id,
    version_number: nextVersion,
  })
}
