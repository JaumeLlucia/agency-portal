import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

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

export async function POST(req: NextRequest) {
  const body = await req.json()
  const item_id = String(body.item_id || '').trim().slice(0, 36)

  if (!item_id) {
    return NextResponse.json({ error: 'item_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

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

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('platforms')
    .eq('client_id', item.client_id)
    .single()

  const liPlatform = brand?.platforms?.find((p: any) => p.platform === 'linkedin')
  const accessToken = liPlatform?.access_token
  const authorId = liPlatform?.platform_user_id

  if (!accessToken || !authorId) {
    return NextResponse.json({
      error: 'LinkedIn not connected.',
      needs_oauth: true,
    }, { status: 400 })
  }

  try {
    const postBody: any = {
      author: `urn:li:person:${authorId}`,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': {
          shareCommentary: { text: item.caption?.slice(0, 3000) || '' },
          shareMediaCategory: item.image_url ? 'IMAGE' : 'NONE',
        },
      },
      visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
    }

    const res = await fetch('https://api.linkedin.com/v2/ugcPosts', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
      },
      body: JSON.stringify(postBody),
    })

    const data = await res.json()

    if (!res.ok) {
      return NextResponse.json({ error: data.message || 'LinkedIn publish failed' }, { status: 400 })
    }

    await supabase
      .from('content_items')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', item_id)

    return NextResponse.json({ success: true, linkedin_id: data.id })

  } catch (err: any) {
    return NextResponse.json({ error: `Publishing failed: ${err.message}` }, { status: 500 })
  }
}