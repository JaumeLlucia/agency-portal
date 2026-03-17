// src/app/api/brand/briefing/route.ts
// POST { client_id: string, raw_notes: string }
// Claude extracts a structured brand profile from raw onboarding call notes.
// Returns the extracted profile for operator review — nothing is saved until
// the operator clicks "Apply" on the brand page.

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
// -
export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const raw_notes = String(body.raw_notes  || '').trim().slice(0, 10000)

  if (!client_id) return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  if (!raw_notes || raw_notes.length < 50) return NextResponse.json({ error: 'Notes too short — add more detail from the call' }, { status: 400 })

  const supabase = await getSupabase()

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, industry')
    .eq('id', client_id)
    .single()

  if (!client) return NextResponse.json({ error: 'Client not found' }, { status: 404 })

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const system = `You are a brand strategist extracting a structured brand profile from raw onboarding call notes.
Read the notes carefully and extract only what is explicitly stated — do not invent or assume anything.
If a field is not mentioned, return null for that field.
Voice adjectives must be single words (e.g. bold, warm, expert, playful).
Content pillars should be thematic titles (e.g. "Behind the scenes", "Client results").
Respond ONLY with valid JSON. No markdown, no explanation.`

  const user = `Client: ${client.name}
Industry: ${client.industry || 'unknown'}

Call notes:
${raw_notes}

Return ONLY this JSON:
{
  "tagline": "one sentence — what the brand does and for whom, or null",
  "mission": "brand mission and values in 2–3 sentences, or null",
  "target_audience": "who they are, their pain points, desires, vocabulary — 3–5 sentences, or null",
  "brand_voice": ["adjective1", "adjective2", "adjective3"],
  "words_to_avoid": ["word1", "word2"],
  "forbidden_topics": ["topic1", "topic2"],
  "content_pillars": ["Pillar 1", "Pillar 2", "Pillar 3", "Pillar 4"],
  "cta_preferences": "how the brand wants people to respond, or null",
  "visual_style": "description of visual aesthetic and mood, or null",
  "primary_color": "#hexcode or null",
  "secondary_color": "#hexcode or null",
  "competitors": ["@account1", "@account2"],
  "platform_notes": "platform-specific notes if mentioned, or null",
  "extraction_notes": "anything important that didn't fit above, or null"
}`

  let parsed: any

  try {
    const response = await anthropic.messages.create({
      model:      'claude-sonnet-4-6',
      max_tokens: 1500,
      system,
      messages:   [{ role: 'user', content: user }],
    })
    const raw   = response.content[0].type === 'text' ? response.content[0].text : ''
    const clean = raw.replace(/```json|```/g, '').trim()
    parsed      = JSON.parse(clean)
  } catch (err: any) {
    return NextResponse.json({ error: `Extraction failed: ${err.message}` }, { status: 500 })
  }

  return NextResponse.json({
    profile:      parsed,
    client_id,
    client_name:  client.name,
    extracted_at: new Date().toISOString(),
  })
}