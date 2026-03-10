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

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await getSupabase()

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, tier')
    .eq('id', id)
    .single()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', id)
    .single()

  return NextResponse.json({ client, brand })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()

  // Sanitize
  const payload = {
    tagline:            String(body.tagline || '').trim().slice(0, 300) || null,
    target_audience:    String(body.target_audience || '').trim().slice(0, 1000) || null,
    voice_adjectives:   Array.isArray(body.voice_adjectives) ? body.voice_adjectives.slice(0, 10) : null,
    words_to_avoid:     Array.isArray(body.words_to_avoid) ? body.words_to_avoid.slice(0, 30) : null,
    forbidden_topics:   Array.isArray(body.forbidden_topics) ? body.forbidden_topics.slice(0, 30) : null,
    primary_color:      String(body.primary_color || '').slice(0, 7) || null,
    secondary_color:    String(body.secondary_color || '').slice(0, 7) || null,
    accent_color:       String(body.accent_color || '').slice(0, 7) || null,
    visual_style:       String(body.visual_style || '').trim().slice(0, 300) || null,
    content_pillars:    Array.isArray(body.content_pillars) ? body.content_pillars.slice(0, 10) : null,
    cta_preferences:    Array.isArray(body.cta_preferences) ? body.cta_preferences.slice(0, 10) : null,
    competitor_handles: Array.isArray(body.competitor_handles) ? body.competitor_handles.slice(0, 20) : null,
    platforms:          Array.isArray(body.platforms) ? body.platforms.slice(0, 10) : [],
    last_updated:       new Date().toISOString(),
  }

  const supabase = await getSupabase()

  const { error } = await supabase
    .from('brand_profiles')
    .update(payload)
    .eq('client_id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true })
}