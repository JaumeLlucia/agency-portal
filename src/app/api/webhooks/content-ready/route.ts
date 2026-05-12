import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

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

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const calendar_id  = String(body.calendar_id || '').trim().slice(0, 36) || null
  const platform     = String(body.platform || '').trim().slice(0, 20)
  const content_type = String(body.content_type || 'post').trim().slice(0, 20)
  const pillar       = String(body.pillar || '').trim().slice(0, 100) || null
  const direction    = String(body.direction || '').trim().slice(0, 500) || null
  const scheduled_at = body.scheduled_at ? new Date(body.scheduled_at).toISOString() : null

  if (!client_id || !platform) {
    return NextResponse.json({ error: 'client_id and platform are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: item, error: itemError } = await supabase
    .from('content_items')
    .insert({
      client_id,
      calendar_id,
      platform,
      content_type,
      pillar,
      scheduled_at,
      status: 'generated',
    })
    .select('id')
    .single()

  if (itemError) return NextResponse.json({ error: itemError.message }, { status: 500 })

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')

  const generateRes = await fetch(`${appUrl}/api/content/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id,
      platform,
      content_type,
      pillar: pillar || '',
      direction: direction || '',
    }),
  })

  if (generateRes.ok) {
    const generated = await generateRes.json()
    await supabase
      .from('content_items')
      .update({
        caption: generated.caption,
        hashtags: generated.hashtags,
        image_prompt: generated.image_prompt,
        model_used: generated.model_used,
        generation_cost: generated.estimated_cost_eur,
        status: 'in_review',
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)
  }

  return NextResponse.json({ success: true, item_id: item.id })
}