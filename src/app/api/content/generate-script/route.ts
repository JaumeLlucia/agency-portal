// src/app/api/content/generate-script/route.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { buildVideoScriptSystemPrompt, type Platform } from '@/lib/brand-prompt'
import { estimateCost } from '@/lib/brand-prompt'
import { inferReelArchetype } from '@/lib/model-router'

// Claude script calls occasionally run 20-30s with long system prompts.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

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

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found')
}

export async function POST(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id || '').trim().slice(0, 36)
  const direction = String(body.direction || '').trim().slice(0, 1500)
  const duration  = Math.min(Math.max(parseInt(body.duration) || 30, 15), 60)
  const platform  = String(body.platform || 'instagram').trim().slice(0, 20) as Platform

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  // Always use Claude for video scripts — brand voice quality is critical
  const systemPrompt = buildVideoScriptSystemPrompt(brand, platform, duration, direction || undefined)
  const userPrompt = `Create a ${duration}-second video script for ${platform}. Return only the JSON object.`

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!, maxRetries: 4 })

  let response: any
  try {
    response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      // 4000 is comfortably above the worst-case for a 30s reel under the new
      // schema (shots[] with audio tags + voice_performance + voiceover_notes +
      // cover_image_prompt + caption + hashtags). The old 2000 limit truncated
      // mid-JSON and produced "Failed to parse script from AI".
      max_tokens: 4000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })
  } catch (err: any) {
    return NextResponse.json({ error: `AI call failed: ${err.message}` }, { status: 500 })
  }

  const rawText  = response.content[0].type === 'text' ? response.content[0].text : ''
  const stopReason = response.stop_reason as string | undefined

  let parsed: any
  try {
    parsed = extractJSON(rawText)
  } catch (parseErr: any) {
    // Surface the actual stop reason and a preview of the raw text so the
    // operator (or n8n logs) can distinguish "model went off-script" from
    // "response was truncated". Without this, every failure looks identical.
    console.error('[generate-script] JSON parse failed', {
      stop_reason: stopReason,
      raw_preview: rawText.slice(0, 800),
      raw_tail:    rawText.slice(-400),
    })
    return NextResponse.json({
      error: 'Failed to parse script from AI',
      stop_reason: stopReason,
      raw_preview: rawText.slice(0, 400),
    }, { status: 500 })
  }

  // Build voiceover from spoken_line fields — this is the ONLY source of truth
  // for what the voice actor reads. spoken_line is intentionally separate from
  // visual_prompt and text_overlay so Claude cannot bleed stage directions in.
  //
  // Join with a paragraph break so ElevenLabs v3 renders a real pause between
  // shots (it treats double newlines as semantic beats). Trailing punctuation
  // and inline [audio tags] / **emphasis** must be preserved verbatim — they
  // become performance in the rendered audio.
  const shots: any[] = Array.isArray(parsed.shots) ? parsed.shots : []
  const voiceover = shots
    .filter((s: any) => s.spoken_line && String(s.spoken_line).trim())
    .map((s: any) => String(s.spoken_line).trim())
    .join('\n\n')

  // Auto-infer the reel archetype from the direction brief so the review page
  // can pre-select the right video generation model.
  const video_archetype = inferReelArchetype({
    needs_spokesperson: body.needs_spokesperson || false,
    has_product_image:  body.has_product_image  || false,
    direction,
  })

  const ALLOWED_PERFORMANCES = ['energetic', 'warm', 'intimate', 'authoritative'] as const
  const voicePerformance = ALLOWED_PERFORMANCES.includes(parsed.voice_performance)
    ? parsed.voice_performance as typeof ALLOWED_PERFORMANCES[number]
    : 'energetic'

  const voiceoverNotes = typeof parsed.voiceover_notes === 'string'
    ? parsed.voiceover_notes.trim().slice(0, 300)
    : null

  const coverImagePrompt = typeof parsed.cover_image_prompt === 'string'
    ? parsed.cover_image_prompt.trim().slice(0, 1000)
    : null

  // Persist caption, hashtags, cover image, and video metadata to content item
  await supabase
    .from('content_items')
    .update({
      caption:      parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:     Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_prompt: coverImagePrompt,
      metadata:     JSON.stringify({
        voiceover,
        shots,
        voice_performance: voicePerformance,
        voiceover_notes:   voiceoverNotes,
        video_archetype,
      }),
      updated_at:   new Date().toISOString(),
    })
    .eq('id', item_id)

  const cost = estimateCost('claude', response.usage.input_tokens, response.usage.output_tokens)
  try {
    await supabase.from('generation_jobs').insert({
      client_id, item_id,
      job_type: 'script',
      model: 'claude-sonnet-4-6',
      cost_eur: cost,
      status: 'completed', triggered_by: 'operator',
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    voiceover,
    shots,
    voice_performance:  voicePerformance,
    voiceover_notes:    voiceoverNotes,
    video_archetype,
    caption:            parsed.caption,
    hashtags:           parsed.hashtags,
    cover_image_prompt: coverImagePrompt,
    cost_eur:           cost,
  })
}