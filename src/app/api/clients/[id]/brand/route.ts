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

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: client_id } = await params
  const supabase = await getSupabase()

  const { data: brand, error } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (error && error.code !== 'PGRST116') {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ brand: brand || null })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: client_id } = await params
  const supabase = await getSupabase()

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', client_id)
    .single()

  if (!client) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const body = await req.json()

  const payload = {
    client_id,
    tagline: String(body.tagline || '').trim().slice(0, 200),
    mission: String(body.mission || '').trim().slice(0, 1000),
    target_audience: String(body.target_audience || '').trim().slice(0, 1000),
    brand_voice: Array.isArray(body.brand_voice)
      ? body.brand_voice.slice(0, 3).map((v: any) => String(v).trim().slice(0, 50))
      : [],
    words_to_avoid: Array.isArray(body.words_to_avoid)
      ? body.words_to_avoid.slice(0, 20).map((v: any) => String(v).trim().slice(0, 50))
      : [],
    content_pillars: Array.isArray(body.content_pillars)
      ? body.content_pillars.slice(0, 8).map((v: any) => String(v).trim().slice(0, 100))
      : [],
    visual_style: String(body.visual_style || '').trim().slice(0, 100),
    primary_color: String(body.primary_color || '#000000').trim().slice(0, 7),
    secondary_color: String(body.secondary_color || '#ffffff').trim().slice(0, 7),
    font_preference: String(body.font_preference || '').trim().slice(0, 100),
    cta_preferences: Array.isArray(body.cta_preferences)
      ? body.cta_preferences.slice(0, 10).map((v: any) => String(v).trim().slice(0, 200))
      : [],
    competitors: Array.isArray(body.competitors)
      ? body.competitors.slice(0, 10).map((v: any) => String(v).trim().slice(0, 100))
      : [],
    forbidden_topics: Array.isArray(body.forbidden_topics)
      ? body.forbidden_topics.slice(0, 20).map((v: any) => String(v).trim().slice(0, 200))
      : [],
    platform_notes: String(body.platform_notes || '').trim().slice(0, 2000),
    website_url: String(body.website_url || '').trim().slice(0, 500),
    visual_brief: String(body.visual_brief || '').trim().slice(0, 5000),
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('brand_profiles')
    .upsert({ ...payload, created_at: new Date().toISOString() }, { onConflict: 'client_id' })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ brand: data })
}