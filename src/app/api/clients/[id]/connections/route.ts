// src/app/api/clients/[id]/connections/route.ts
//
// CRUD for social_accounts — stores OAuth tokens per client per platform.
// Used by the connections page for manual token management.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { encryptToken, decryptToken, maskToken } from '@/lib/crypto-tokens'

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

// GET — List connected accounts for a client
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await params
  const supabase = await getSupabase()

  const { data: accounts, error } = await supabase
    .from('social_accounts')
    .select('id, platform, platform_user_id, access_token, token_expires_at, created_at')
    .eq('client_id', clientId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Mask tokens in response — decrypt first so the preview shows the real
  // first/last 4 chars rather than the enc:v1 ciphertext envelope.
  const masked = (accounts || []).map(a => ({
    ...a,
    access_token: a.access_token ? maskToken(decryptToken(a.access_token)) : null,
    connected: !!a.access_token,
  }))

  return NextResponse.json({ accounts: masked })
}

// POST — Create or update a social account connection
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await params
  const body = await req.json()

  const platform = String(body.platform || '').trim()
  const access_token = String(body.access_token || '').trim()
  const platform_user_id = String(body.platform_user_id || '').trim()

  if (!platform || !access_token) {
    return NextResponse.json({ error: 'platform and access_token are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Check if connection already exists
  const { data: existing } = await supabase
    .from('social_accounts')
    .select('id')
    .eq('client_id', clientId)
    .eq('platform', platform)
    .single()

  if (existing) {
    // Update existing
    const updateData: any = { access_token: encryptToken(access_token), updated_at: new Date().toISOString() }
    if (platform_user_id) updateData.platform_user_id = platform_user_id
    // LinkedIn-specific: store URN in the right field
    if (platform === 'linkedin' && platform_user_id) {
      if (platform_user_id.includes('organization')) {
        updateData.linkedin_org_urn = platform_user_id
      } else {
        updateData.linkedin_person_urn = platform_user_id
      }
    }

    const { error } = await supabase
      .from('social_accounts')
      .update(updateData)
      .eq('id', existing.id)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true, action: 'updated' })
  } else {
    // Insert new
    const insertData: any = {
      client_id: clientId,
      platform,
      access_token: encryptToken(access_token),
      platform_user_id: platform_user_id || null,
      connected_at: new Date().toISOString(),
    }
    if (platform === 'linkedin' && platform_user_id) {
      if (platform_user_id.includes('organization')) {
        insertData.linkedin_org_urn = platform_user_id
      } else {
        insertData.linkedin_person_urn = platform_user_id
      }
    }

    const { error } = await supabase
      .from('social_accounts')
      .insert(insertData)

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ success: true, action: 'created' })
  }
}

// DELETE — Remove a social account connection
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await params
  const platform = req.nextUrl.searchParams.get('platform')

  if (!platform) {
    return NextResponse.json({ error: 'platform query parameter is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { error } = await supabase
    .from('social_accounts')
    .delete()
    .eq('client_id', clientId)
    .eq('platform', platform)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
