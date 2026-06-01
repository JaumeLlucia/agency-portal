// src/app/api/publish/tiktok/route.ts
//
// TikTok Content Posting API v2 — supports photo posts and carousels.
// Reads OAuth token from social_accounts table (standardized with Instagram/LinkedIn).
// TikTok API: https://developers.tiktok.com/doc/content-posting-api-reference-direct-post

import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { decryptToken } from '@/lib/crypto-tokens'
import { verifyPublishAccess } from '@/lib/publish-auth'
import { sendPublishConfirmationEmail } from '@/lib/email'

function getSupabase() { return createServiceClient() }

export async function POST(req: NextRequest) {
  if (!await verifyPublishAccess(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const item_id = String(body.item_id || '').trim().slice(0, 36)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  const supabase = getSupabase()

  // Fetch content item
  const { data: item, error: itemErr } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .single()

  if (itemErr || !item) {
    return NextResponse.json({ error: 'Content item not found' }, { status: 404 })
  }

  if (item.status !== 'approved') {
    return NextResponse.json({ error: 'Content must be approved before publishing' }, { status: 400 })
  }

  // Fetch TikTok OAuth token from social_accounts
  const { data: account } = await supabase
    .from('social_accounts')
    .select('access_token, platform_user_id')
    .eq('client_id', item.client_id)
    .eq('platform', 'tiktok')
    .single()

  if (!account?.access_token) {
    return NextResponse.json({
      error: 'TikTok not connected. Connect the account in the client connections page.',
      needs_oauth: true,
    }, { status: 400 })
  }

  const accessToken = decryptToken(account.access_token)

  try {
    // Build caption with hashtags
    const hashtagText = (item.hashtags?.length ?? 0) > 0
      ? '\n\n' + item.hashtags.map((h: string) => `#${h.replace(/^#/, '')}`).join(' ')
      : ''
    const caption = `${item.caption}${hashtagText}`.slice(0, 2200)

    // Determine content type and collect media URLs
    const metadata = typeof item.metadata === 'string' ? JSON.parse(item.metadata) : item.metadata
    const isCarousel = item.content_type === 'carousel' && metadata?.slides?.length > 0
    const isVideo = (item.content_type === 'reel' || item.content_type === 'video') && item.video_url

    let publishPayload: any

    if (isVideo) {
      // Video post via TikTok Content Posting API
      publishPayload = {
        post_info: {
          title: caption,
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: 'PULL_FROM_URL',
          video_url: item.video_url,
        },
      }
    } else if (isCarousel) {
      // Photo carousel — multiple images
      const imageUrls = metadata.slides
        .map((s: any) => s.image_url)
        .filter(Boolean)

      if (imageUrls.length === 0) {
        return NextResponse.json({ error: 'Carousel has no images to publish' }, { status: 400 })
      }

      publishPayload = {
        post_info: {
          title: caption,
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_comment: false,
        },
        source_info: {
          source: 'PULL_FROM_URL',
          photo_cover_index: 0,
          photo_images: imageUrls,
        },
        media_type: 'PHOTO',
      }
    } else {
      // Single photo post
      if (!item.image_url) {
        return NextResponse.json({ error: 'No media to publish' }, { status: 400 })
      }

      publishPayload = {
        post_info: {
          title: caption,
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_comment: false,
        },
        source_info: {
          source: 'PULL_FROM_URL',
          photo_images: [item.image_url],
        },
        media_type: 'PHOTO',
      }
    }

    // Call TikTok Content Posting API
    const publishRes = await fetch(
      'https://open.tiktokapis.com/v2/post/publish/content/init/',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(publishPayload),
      }
    )

    const publishData = await publishRes.json()

    if (publishData.error?.code) {
      console.error('TikTok API error:', publishData)
      return NextResponse.json({
        error: publishData.error?.message || 'TikTok publish failed',
        details: publishData.error,
      }, { status: 400 })
    }

    const tiktokPublishId = publishData.data?.publish_id

    // Mark as published in DB
    await supabase
      .from('content_items')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
        platform_post_id: tiktokPublishId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    // Notify client — fire-and-forget
    ;(async () => {
      try {
        const { data: clientRow } = await supabase.from('clients').select('email, name').eq('id', item.client_id).single()
        if (clientRow?.email) {
          await sendPublishConfirmationEmail({
            clientName: clientRow.name || 'Your Brand',
            clientEmail: clientRow.email,
            platform: 'tiktok',
            contentType: item.content_type || 'post',
          })
        }
      } catch {}
    })()

    return NextResponse.json({ success: true, tiktok_publish_id: tiktokPublishId })

  } catch (err: any) {
    console.error('TikTok publish error:', err)
    return NextResponse.json({ error: `Publishing failed: ${err.message}` }, { status: 500 })
  }
}
