import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { verifyOperatorAccess } from '@/lib/publish-auth'

function getSupabase() { return createServiceClient() }

export async function POST(req: NextRequest) {
  if (!await verifyOperatorAccess(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()

  const payload = {
    client_id:       String(body.client_id || '').trim().slice(0, 36),
    platform:        String(body.platform || '').trim().slice(0, 20),
    content_type:    String(body.content_type || 'post').trim().slice(0, 20),
    pillar:          String(body.pillar || '').trim().slice(0, 100) || null,
    caption:         String(body.caption || '').trim().slice(0, 2200) || null,
    hashtags:        Array.isArray(body.hashtags) ? body.hashtags.slice(0, 30) : [],
    image_prompt:    String(body.image_prompt || '').trim().slice(0, 1000) || null,
    model_used:      String(body.model_used || '').trim().slice(0, 50) || null,
    generation_cost: typeof body.generation_cost === 'number' ? body.generation_cost : null,
    status:          'in_review',
  }

  if (!payload.client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = getSupabase()

  const { data, error } = await supabase
    .from('content_items')
    .insert(payload)
    .select('id')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ id: data.id })
}