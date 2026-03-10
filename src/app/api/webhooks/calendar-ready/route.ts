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
  if (!secret) return false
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
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const rawMonth = String(body.month || '').trim()
  const month = rawMonth
    ? new Date(rawMonth).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10)
  const themes = Array.isArray(body.themes) ? body.themes.slice(0, 20) : []
  const notes = String(body.notes || '').trim().slice(0, 1000) || null

  if (!client_id || !month) {
    return NextResponse.json({ error: 'client_id and month are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data, error } = await supabase
    .from('content_calendars')
    .upsert({
      client_id,
      month,
      themes,
      notes,
      status: 'draft',
      generated_at: new Date().toISOString(),
    }, { onConflict: 'client_id,month' })
    .select('id')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ success: true, calendar_id: data.id })
}