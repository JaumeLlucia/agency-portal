import { createServiceClient } from '@/lib/supabase-server'
import { cookies } from 'next/headers'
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

  // Fetch the content item
  const { data: item, error: itemErr } = await supabase
    .from('content_items')
    .select('id, client_id, caption, hashtags, image_url, content_type, status')
    .eq('id', item_id)
    .single()

  if (itemErr || !item) {
    return NextResponse.json({ error: 'Content item not found' }, { status: 404 })
  }

  if (item.status === 'published') {
    return NextResponse.json({ error: 'Already published' }, { status: 409 })
  }

  // Fetch LinkedIn OAuth credentials
  const { data: account } = await supabase
    .from('social_accounts')
    .select('access_token, linkedin_person_urn, linkedin_org_urn')
    .eq('client_id', item.client_id)
    .eq('platform', 'linkedin')
    .single()

  if (!account?.access_token) {
    return NextResponse.json({
      error: 'Client needs to connect their LinkedIn account first.',
      needs_oauth: true,
    }, { status: 400 })
  }

  const accessToken = decryptToken(account.access_token)
  // Prefer company page (org URN), fall back to personal
  const authorUrn = account.linkedin_org_urn || account.linkedin_person_urn

  if (!authorUrn) {
    return NextResponse.json({ error: 'LinkedIn URN not configured for this client.' }, { status: 400 })
  }

  try {
    // Build post text (caption + hashtags)
    const hashtagText = (item.hashtags?.length ?? 0) > 0
      ? '\n\n' + item.hashtags.map((h: string) => `#${h.replace(/^#/, '')}`).join(' ')
      : ''
    const postText = `${item.caption}${hashtagText}`.slice(0, 3000)

    let shareMediaCategory = 'NONE'
    const media: any[] = []

    // If we have an image, upload it to LinkedIn first
    if (item.image_url) {
      const registerRes = await fetch('https://api.linkedin.com/v2/assets?action=registerUpload', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
        },
        body: JSON.stringify({
          registerUploadRequest: {
            recipes: ['urn:li:digitalmediaRecipe:feedshare-image'],
            owner: authorUrn,
            serviceRelationships: [{
              relationshipType: 'OWNER',
              identifier: 'urn:li:userGeneratedContent',
            }],
          },
        }),
      })

      const registerData = await registerRes.json()
      const uploadMechanism = registerData?.value?.uploadMechanism
      const uploadUrl = uploadMechanism?.['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest']?.uploadUrl
      const assetUrn = registerData?.value?.asset

      if (uploadUrl && assetUrn) {
        // Download from Supabase Storage and upload to LinkedIn
        const imageRes = await fetch(item.image_url)
        const imageBuffer = await imageRes.arrayBuffer()

        await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'image/jpeg',
          },
          body: imageBuffer,
        })

        shareMediaCategory = 'IMAGE'
        media.push({
          status: 'READY',
          description: { text: '' },
          media: assetUrn,
          title: { text: '' },
        })
      }
    }

    // Create UGC post on LinkedIn
    const ugcPayload: any = {
      author: authorUrn,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': {
          shareCommentary: { text: postText },
          shareMediaCategory,
          ...(media.length > 0 ? { media } : {}),
        },
      },
      visibility: {
        'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
      },
    }

    const postRes = await fetch('https://api.linkedin.com/v2/ugcPosts', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
      },
      body: JSON.stringify(ugcPayload),
    })

    const postData = await postRes.json()

    if (!postRes.ok) {
      console.error('LinkedIn API error:', postData)
      return NextResponse.json({
        error: postData?.message || 'LinkedIn publish failed',
        details: postData,
      }, { status: 400 })
    }

    // LinkedIn returns the post ID in the `id` field or the `x-restli-id` header
    const linkedinPostId = postData?.id || postRes.headers.get('x-restli-id')

    // Mark as published in DB
    await supabase
      .from('content_items')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
        platform_post_id: linkedinPostId,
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
            platform: 'linkedin',
            contentType: item.content_type || 'post',
          })
        }
      } catch {}
    })()

    return NextResponse.json({ success: true, linkedin_post_id: linkedinPostId })

  } catch (err: any) {
    console.error('LinkedIn publish error:', err)
    return NextResponse.json({ error: `Publishing failed: ${err.message}` }, { status: 500 })
  }
}