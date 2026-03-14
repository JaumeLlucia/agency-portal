// src/app/api/brand/extract-preferences/route.ts
// POST { client_id, force? }
// Reads approved/revision history, extracts implicit brand rules via Claude,
// writes to brand_profiles.learned_preferences.
// Call after 8+ approvals, or monthly via n8n.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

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

const MIN_APPROVALS = 8

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const force     = Boolean(body.force)

  if (!client_id) return NextResponse.json({ error: 'client_id is required' }, { status: 400 })

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('id, tagline, brand_voice, content_pillars')
    .eq('client_id', client_id)
    .single()

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  const { data: approvedItems } = await supabase
    .from('content_items')
    .select('platform, content_type, pillar, caption, hashtags, approval_notes')
    .eq('client_id', client_id)
    .in('status', ['approved', 'published'])
    .not('caption', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(50)

  if (!approvedItems || (approvedItems.length < MIN_APPROVALS && !force)) {
    return NextResponse.json({
      skipped: true,
      reason: `Only ${approvedItems?.length || 0} approved items. Need ${MIN_APPROVALS}+ for meaningful extraction.`,
      count: approvedItems?.length || 0,
    })
  }

  const { data: revisionItems } = await supabase
    .from('content_items')
    .select('platform, content_type, caption, revision_notes')
    .eq('client_id', client_id)
    .eq('status', 'revision_requested')
    .not('revision_notes', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(20)

  const approvedSample = (approvedItems || []).slice(0, 30).map((item, i) =>
    `[APPROVED ${i + 1}] ${item.platform} | ${item.content_type} | pillar: ${item.pillar || '-'}\n${item.caption?.slice(0, 300)}${item.approval_notes ? `\nNote: ${item.approval_notes}` : ''}`
  ).join('\n\n')

  const revisionSample = (revisionItems || []).slice(0, 10).map((item, i) =>
    `[REVISION ${i + 1}] ${item.platform} | ${item.content_type}\nRejected: ${item.caption?.slice(0, 200)}\nReason: ${item.revision_notes}`
  ).join('\n\n')

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    system: `You are a brand intelligence analyst reviewing content approval history to extract implicit brand preferences.
Identify concrete patterns in what was approved vs rejected.
Write specific, actionable rules in second person. Max 15 rules.
Format: one rule per line starting with a verb (Use / Avoid / Always / Never / Prefer / Keep).`,
    messages: [{
      role: 'user',
      content: `Brand: ${brand.tagline || 'unknown'}\nVoice: ${(brand.brand_voice || []).join(', ')}\nPillars: ${(brand.content_pillars || []).join(', ')}\n\nAPPROVED CONTENT:\n${approvedSample}\n\n${revisionSample ? `REVISIONS:\n${revisionSample}` : ''}`,
    }],
  })

  const learnedPreferences = response.content[0].type === 'text' ? response.content[0].text.trim() : ''
  if (!learnedPreferences) return NextResponse.json({ error: 'AI returned empty result' }, { status: 500 })

  const { error: updateErr } = await supabase
    .from('brand_profiles')
    .update({ learned_preferences: learnedPreferences, updated_at: new Date().toISOString() })
    .eq('client_id', client_id)

  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 500 })

  const cost = (response.usage.input_tokens * 2.77 + response.usage.output_tokens * 13.9) / 1_000_000
  try {
    await supabase.from('generation_jobs').insert({
      client_id, job_type: 'preference_extraction',
      model: 'claude-sonnet-4-6', cost_eur: cost,
      status: 'completed', triggered_by: body.triggered_by || 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    learned_preferences: learnedPreferences,
    approved_count: (approvedItems || []).length,
    revision_count: (revisionItems || []).length,
    cost_eur: cost,
  })
}