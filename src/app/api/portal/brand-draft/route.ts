/**
 * POST /api/portal/brand-draft
 *
 * Client submits a self-service brand profile. Stored as `brand_profiles.client_submission`
 * (JSONB) so the operator can review and apply it without overwriting curated data.
 * Also sets `clients.onboarding_status = 'profile_submitted'` and fires an
 * operator_notification so the operator knows to review it.
 */

import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'

async function getClientRecord() {
  const clerkUser = await currentUser()
  if (!clerkUser) return null

  const email = clerkUser.emailAddresses[0]?.emailAddress
  if (!email) return null

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, email')
    .eq('email', email)
    .single()

  return client ? { client, supabase } : null
}

export async function POST(req: NextRequest) {
  const record = await getClientRecord()
  if (!record) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { client, supabase } = record

  const body = await req.json().catch(() => ({}))

  const submission = {
    company_name:    String(body.company_name   || '').slice(0, 200),
    website:         String(body.website        || '').slice(0, 500),
    tagline:         String(body.tagline        || '').slice(0, 300),
    mission:         String(body.mission        || '').slice(0, 1000),
    target_audience: String(body.target_audience || '').slice(0, 500),
    brand_voice:     Array.isArray(body.brand_voice) ? body.brand_voice.slice(0, 10) : [],
    content_pillars: Array.isArray(body.content_pillars) ? body.content_pillars.slice(0, 10) : [],
    visual_style:    String(body.visual_style   || '').slice(0, 100),
    primary_color:   String(body.primary_color  || '').slice(0, 20),
    secondary_color: String(body.secondary_color || '').slice(0, 20),
    competitors:     String(body.competitors    || '').slice(0, 500),
    submitted_at:    new Date().toISOString(),
  }

  // Upsert brand profile with client_submission
  const { error: brandErr } = await supabase
    .from('brand_profiles')
    .upsert(
      {
        client_id:          client.id,
        client_submission:  submission,
        client_submitted_at: new Date().toISOString(),
        // Pre-populate real fields from submission if they're currently empty
        website_url:        submission.website || undefined,
        tagline:            submission.tagline || undefined,
        updated_at:         new Date().toISOString(),
      },
      { onConflict: 'client_id' }
    )

  if (brandErr) {
    console.error('brand-draft upsert error:', brandErr)
    return NextResponse.json({ error: brandErr.message }, { status: 500 })
  }

  // Mark client onboarding as submitted
  await supabase
    .from('clients')
    .update({ onboarding_status: 'profile_submitted', updated_at: new Date().toISOString() })
    .eq('id', client.id)

  // Notify operator
  await supabase.from('operator_notifications').insert({
    type:      'brand_draft_submitted',
    client_id: client.id,
    message:   `${client.name} submitted their brand profile draft. Review and complete it in the brand editor.`,
    data:      { client_id: client.id, email: client.email },
    read:      false,
    created_at: new Date().toISOString(),
  })

  return NextResponse.json({ success: true })
}

export async function GET() {
  const record = await getClientRecord()
  if (!record) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { client, supabase } = record

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('client_submission, client_submitted_at')
    .eq('client_id', client.id)
    .single()

  return NextResponse.json({
    client_submission:   brand?.client_submission || null,
    client_submitted_at: brand?.client_submitted_at || null,
  })
}
