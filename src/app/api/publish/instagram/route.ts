import { createServiceClient } from '@/lib/supabase-server'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { decryptToken } from '@/lib/crypto-tokens'
import { verifyPublishAccess } from '@/lib/publish-auth'
import { sendPublishConfirmationEmail } from '@/lib/email'

export const maxDuration = 60

// Instagram processes media containers asynchronously. Calling media_publish before
// the container reaches FINISHED status causes error 9007 "Media ID is not available".
async function waitForContainer(containerId: string, accessToken: string): Promise<void> {
  const maxAttempts = 12
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 3000))
    const res = await fetch(
      `https://graph.instagram.com/v21.0/${containerId}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`
    )
    const data = await res.json()
    const status: string = data.status_code ?? ''
    if (status === 'FINISHED') return
    if (status === 'ERROR') throw new Error(`Instagram container processing failed (ERROR)`)
    if (status === 'EXPIRED') throw new Error(`Instagram container expired before publishing`)
    // IN_PROGRESS — keep polling
  }
  throw new Error('Instagram container status check timed out (36s)')
}

function getSupabase() { return createServiceClient() }

function firePublishEmail(client: { name: string; email: string | null } | null, contentType: string) {
  if (!client?.email) return
  sendPublishConfirmationEmail({
    clientName: client.name || 'Your Brand',
    clientEmail: client.email,
    platform: 'instagram',
    contentType: contentType || 'post',
  }).catch(() => {})
}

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
  const { data: item, error: itemError } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .single()

  if (itemError || !item) {
    return NextResponse.json({ error: 'Content item not found' }, { status: 404 })
  }

  if (item.status !== 'approved') {
    return NextResponse.json({ error: 'Content must be approved before publishing' }, { status: 400 })
  }

  // Fetch client OAuth token
  const { data: client } = await supabase
    .from('clients')
    .select('id, name, email')
    .eq('id', item.client_id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  // Fetch Instagram OAuth token from social_accounts (standardized storage)
  const { data: account } = await supabase
    .from('social_accounts')
    .select('access_token, platform_user_id')
    .eq('client_id', item.client_id)
    .eq('platform', 'instagram')
    .single()

  const accessToken = decryptToken(account?.access_token)
  const igUserId = account?.platform_user_id

  if (!accessToken || !igUserId) {
    return NextResponse.json({
      error: 'Instagram not connected. Connect the account in the client connections page.',
      needs_oauth: true,
    }, { status: 400 })
  }

  try {
    // Build caption with hashtags
    const caption = [
      item.caption,
      item.hashtags?.length > 0 ? '\n\n' + item.hashtags.map((h: string) => `#${h.replace(/^#/, '')}`).join(' ') : '',
    ].filter(Boolean).join('')

    // Handle carousels: create individual media containers for each slide, then group them
    if (item.content_type === 'carousel' && item.metadata?.slides?.length) {
      const slides = item.metadata.slides
      const mediaIds: string[] = []

      console.log(`Processing carousel with ${slides.length} slides`)

      // Step 1: Create media containers for each slide
      for (const slide of slides) {
        if (!slide.image_url) {
          console.warn(`Slide ${slide.slide_number} missing image_url, skipping`)
          continue
        }

        console.log(`Creating carousel item container for slide ${slide.slide_number}: ${slide.image_url.slice(0, 80)}...`)

        // is_carousel_item=true is REQUIRED — without it Instagram creates a standard media
        // container that cannot be used as a carousel child, causing carousel creation to fail
        const slideParams = new URLSearchParams()
        slideParams.append('access_token', accessToken)
        slideParams.append('image_url', slide.image_url)
        slideParams.append('is_carousel_item', 'true')

        const slideRes = await fetch(
          `https://graph.instagram.com/v21.0/${igUserId}/media`,
          {
            method: 'POST',
            body: slideParams,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          }
        )
        const slideContainer = await slideRes.json()

        console.log(`Slide ${slide.slide_number} response:`, JSON.stringify(slideContainer, null, 2).slice(0, 300))

        if (slideContainer.error) {
          console.error(`Carousel slide ${slide.slide_number} failed:`, slideContainer.error)
          return NextResponse.json(
            { error: `Carousel slide creation failed: ${slideContainer.error.message}` },
            { status: 400 }
          )
        }

        if (!slideContainer.id) {
          console.error(`Carousel slide ${slide.slide_number} returned no ID:`, slideContainer)
          return NextResponse.json(
            { error: `Carousel slide creation returned no ID` },
            { status: 400 }
          )
        }

        mediaIds.push(slideContainer.id)
        console.log(`Slide ${slide.slide_number} container created: ${slideContainer.id}`)
      }

      if (mediaIds.length < 2) {
        return NextResponse.json({ error: 'Carousel requires at least 2 slides' }, { status: 400 })
      }

      // Step 2: Create carousel container grouping all slides
      const params = new URLSearchParams()
      params.append('access_token', accessToken)
      params.append('media_type', 'CAROUSEL')
      params.append('caption', caption.slice(0, 2200))

      // Instagram Graph API expects children as a comma-separated list (official format)
      params.append('children', mediaIds.join(','))

      console.log(`[instagram] creating carousel: ${mediaIds.length} slides`)

      const carouselRes = await fetch(
        `https://graph.instagram.com/v21.0/${igUserId}/media`,
        {
          method: 'POST',
          body: params,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          }
        }
      )
      const carousel = await carouselRes.json()

      console.log('Carousel API response status:', carouselRes.status)
      console.log('Carousel response:', JSON.stringify(carousel, null, 2).slice(0, 500))

      if (carousel.error) {
        // Fallback: If carousel fails, post first slide instead
        console.warn(`Carousel creation failed (error code ${carousel.error.code}): ${carousel.error.message}. Falling back to single image post.`)
        console.warn('Full error:', JSON.stringify(carousel.error, null, 2))

        const firstSlideParams = new URLSearchParams({
          access_token: accessToken,
          caption: caption.slice(0, 2200),
          image_url: slides[0].image_url,
        })

        const fallbackRes = await fetch(
          `https://graph.instagram.com/v21.0/${igUserId}/media?${firstSlideParams}`,
          { method: 'POST' }
        )
        const fallbackContainer = await fallbackRes.json()

        if (fallbackContainer.error) {
          const igErr = fallbackContainer.error
          return NextResponse.json({ error: `Instagram error ${igErr.code}: ${igErr.message}` }, { status: 400 })
        }

        const publishRes = await fetch(
          `https://graph.instagram.com/v21.0/${igUserId}/media_publish`,
          {
            method: 'POST',
            body: new URLSearchParams({
              creation_id: fallbackContainer.id,
              access_token: accessToken,
            }),
          }
        )
        const published = await publishRes.json()

        if (published.error) {
          const igErr = published.error
          return NextResponse.json({ error: `Instagram publish error ${igErr.code}: ${igErr.message}` }, { status: 400 })
        }

        await supabase
          .from('content_items')
          .update({
            status: 'published',
            published_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            platform_post_id: String(published.id),
          })
          .eq('id', item_id)

        firePublishEmail(client, item.content_type)
        return NextResponse.json({
          success: true,
          instagram_id: published.id,
          note: 'Carousel API not supported - posted first slide only. Remaining 4 slides available in metadata.'
        })
      }

      // Step 3: Wait for carousel container to finish processing, then publish
      console.log('Carousel created successfully. Waiting for container to be ready...')
      await waitForContainer(carousel.id, accessToken)
      console.log(`Carousel container ready. Publishing...`)

      const publishRes = await fetch(
        `https://graph.instagram.com/v21.0/${igUserId}/media_publish`,
        {
          method: 'POST',
          body: new URLSearchParams({
            creation_id: carousel.id,
            access_token: accessToken,
          }),
        }
      )
      const published = await publishRes.json()

      console.log('Publish response status:', publishRes.status)
      console.log('Publish response:', JSON.stringify(published, null, 2).slice(0, 300))

      if (published.error) {
        const igErr = published.error
        console.error(`Publish failed: code ${igErr.code}, message: ${igErr.message}`)
        return NextResponse.json({ error: `Instagram publish error ${igErr.code}: ${igErr.message}` }, { status: 400 })
      }

      // Update content item status
      await supabase
        .from('content_items')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          platform_post_id: String(published.id),
        })
        .eq('id', item_id)

      console.log(`Successfully published carousel with ${mediaIds.length} slides to Instagram post ${published.id}`)
      firePublishEmail(client, item.content_type)
      return NextResponse.json({ success: true, instagram_id: published.id, carousel_slides: mediaIds.length })
    }

    // ── Handle single posts, reels, and stories ────────────────────────────
    const containerParams = new URLSearchParams({
      access_token: accessToken,
    })

    if (item.content_type === 'story') {
      // Instagram Stories: media_type=STORIES, no caption support in Graph API
      containerParams.set('media_type', 'STORIES')
      if (item.video_url) {
        containerParams.set('video_url', item.video_url)
      } else if (item.image_url) {
        containerParams.set('image_url', item.image_url)
      } else {
        return NextResponse.json({ error: 'No media to publish for story' }, { status: 400 })
      }
    } else if (item.content_type === 'reel' && item.video_url) {
      containerParams.set('caption', caption.slice(0, 2200))
      containerParams.set('media_type', 'REELS')
      containerParams.set('video_url', item.video_url)
    } else if (item.image_url) {
      containerParams.set('caption', caption.slice(0, 2200))
      containerParams.set('image_url', item.image_url)
    } else {
      return NextResponse.json({ error: 'No media to publish' }, { status: 400 })
    }

    const containerRes = await fetch(
      `https://graph.instagram.com/v21.0/${igUserId}/media?${containerParams}`,
      { method: 'POST' }
    )
    const container = await containerRes.json()

    if (container.error) {
      const igErr = container.error
      const hint =
        igErr.code === 190 ? ' — Token expired or invalid. Reconnect in the connections page.' :
        igErr.code === 100 ? ' — Invalid parameter (image URL may not be publicly accessible).' :
        igErr.code === 9007 ? ' — Account is not a Professional account (Business or Creator required).' :
        ''
      return NextResponse.json({ error: `Instagram error ${igErr.code}: ${igErr.message}${hint}` }, { status: 400 })
    }

    // Wait for Instagram to finish processing the container before publishing
    await waitForContainer(container.id, accessToken)

    // Step 2 — Publish container
    const publishRes = await fetch(
      `https://graph.instagram.com/v21.0/${igUserId}/media_publish`,
      {
        method: 'POST',
        body: new URLSearchParams({
          creation_id: container.id,
          access_token: accessToken,
        }),
      }
    )
    const published = await publishRes.json()

    if (published.error) {
      const igErr = published.error
      return NextResponse.json({ error: `Instagram publish error ${igErr.code}: ${igErr.message}` }, { status: 400 })
    }

    // Update content item status
    await supabase
      .from('content_items')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        platform_post_id: String(published.id),
      })
      .eq('id', item_id)

    firePublishEmail(client, item.content_type)
    return NextResponse.json({ success: true, instagram_id: published.id })

  } catch (err: any) {
    return NextResponse.json({ error: `Publishing failed: ${err.message}` }, { status: 500 })
  }
}