// src/app/api/content/generate-script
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
  const body = await req.json()
  const client_id    = String(body.client_id || '').trim().slice(0, 36)
  const item_id      = String(body.item_id || '').trim().slice(0, 36)
  const direction    = String(body.direction || '').trim().slice(0, 500)
  const duration     = Math.min(Math.max(parseInt(body.duration) || 30, 15), 60)
  const platform     = String(body.platform || 'instagram').trim().slice(0, 20)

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

  const voice = brand.voice_adjectives?.join(', ') || 'professional, friendly'
  const pillars = brand.content_pillars?.join(', ') || 'general content'
  const avoid = brand.words_to_avoid?.join(', ') || 'none'

  const systemPrompt = `You are a professional video scriptwriter for social media content.

BRAND: ${brand.tagline || 'No tagline'}
TARGET AUDIENCE: ${brand.target_audience || 'General audience'}
BRAND VOICE: ${voice}
CONTENT PILLARS: ${pillars}
VISUAL STYLE: ${brand.visual_style || 'Not specified'}
WORDS TO NEVER USE: ${avoid}
PLATFORM: ${platform}
DURATION: ${duration} seconds

Write a short-form social media video script. The voiceover should be natural and conversational.
Each shot should be visually distinct and achievable with AI image/video generation.

RESPONSE FORMAT — respond ONLY with valid JSON, no markdown:
{
  "voiceover": "full narration text read aloud, natural speech",
  "shots": [
    {
      "order": 1,
      "duration_seconds": 5,
      "visual_prompt": "detailed AI video generation prompt for this shot",
      "text_overlay": "optional text shown on screen or null"
    }
  ],
  "caption": "social media caption for this video",
  "hashtags": ["hashtag1", "hashtag2"]
}`

  const userPrompt = `Create a ${duration}-second video script for ${platform}.${direction ? ` Direction: ${direction}.` : ''} Return only the JSON object.`

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  let rawText: string
  let inputTokens: number
  let outputTokens: number

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })
    rawText = response.content[0].type === 'text' ? response.content[0].text : ''
    inputTokens = response.usage.input_tokens
    outputTokens = response.usage.output_tokens
  } catch (err: any) {
    return NextResponse.json({ error: `Script generation failed: ${err.message}` }, { status: 500 })
  }

  let parsed: any
  try {
    const clean = rawText.replace(/```json|```/g, '').trim()
    parsed = JSON.parse(clean)
  } catch {
    return NextResponse.json({ error: 'Failed to parse script', raw: rawText }, { status: 500 })
  }

  // Store script in content_item
  await supabase
    .from('content_items')
    .update({
      caption: parsed.caption?.trim().slice(0, 2200) || null,
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      updated_at: new Date().toISOString(),
    })
    .eq('id', item_id)

  // Log job
  const cost = (inputTokens * 2.77 + outputTokens * 13.9) / 1_000_000
  await supabase.from('generation_jobs').insert({
    client_id, item_id,
    job_type: 'video_script',
    model: 'claude-sonnet-4-6',
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_eur: cost,
    status: 'completed',
    triggered_by: 'operator',
  })

  return NextResponse.json({
    voiceover: parsed.voiceover,
    shots: parsed.shots,
    caption: parsed.caption,
    hashtags: parsed.hashtags,
  })
}