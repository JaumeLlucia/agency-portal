// src/app/api/content/suggest-directions/route.ts
// Fast, cheap direction suggestions — non-critical helper for the generation UI.
// Uses brand tagline + pillar + content type only (not full DNA card).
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

export async function POST(req: NextRequest) {
  try {
    const body        = await req.json()
    const client_id   = String(body.client_id   || '').trim().slice(0, 36)
    const pillar      = String(body.pillar       || '').trim().slice(0, 100)
    const content_type = String(body.content_type || 'post').trim().slice(0, 30)
    const platform    = String(body.platform     || 'instagram').trim().slice(0, 20)

    if (!client_id) {
      return NextResponse.json({ error: 'client_id required' }, { status: 400 })
    }

    const supabase = await getSupabase()
    const { data: brand } = await supabase
      .from('brand_profiles')
      .select('tagline, mission, brand_voice, content_pillars, target_audience')
      .eq('client_id', client_id)
      .single()

    if (!brand) {
      return NextResponse.json({ error: 'Brand not found' }, { status: 404 })
    }

    const brandSummary = [
      brand.tagline ? `Brand tagline: "${brand.tagline}"` : null,
      brand.mission ? `Brand mission: ${brand.mission}` : null,
      brand.brand_voice?.length ? `Voice: ${brand.brand_voice.join(', ')}` : null,
      brand.target_audience ? `Audience: ${brand.target_audience}` : null,
    ].filter(Boolean).join('\n')

    const systemPrompt = `You are a creative director helping a social media content agency plan posts. You suggest concise creative directions — each one is a brief for a single post. Keep each suggestion 1–2 sentences. Be specific, not generic.`

    const userPrompt = `${brandSummary}

Content pillar: ${pillar || 'general'}
Content type: ${content_type} on ${platform}

Suggest exactly 4 distinct creative directions for this brand's next ${content_type}. Each direction should give the writer a clear angle, topic, or hook to execute. Different perspectives, not variations of the same idea.

Return only a JSON object: { "suggestions": ["...", "...", "...", "..."] }`

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const response = await anthropic.messages.create({
      model:      'claude-haiku-4-5-20251001',
      max_tokens: 400,
      system:     systemPrompt,
      messages:   [{ role: 'user', content: userPrompt }],
    })

    const rawText = response.content[0].type === 'text' ? response.content[0].text : ''
    let parsed: { suggestions: string[] }
    try {
      const clean = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
      parsed = JSON.parse(clean)
    } catch {
      const start = rawText.indexOf('{')
      const end   = rawText.lastIndexOf('}')
      parsed = JSON.parse(rawText.slice(start, end + 1))
    }

    return NextResponse.json({ suggestions: parsed.suggestions || [] })
  } catch {
    // Fail silently — this is a non-critical UI helper
    return NextResponse.json({ suggestions: [] }, { status: 200 })
  }
}
