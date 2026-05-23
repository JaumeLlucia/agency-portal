// src/app/api/content/generate-script/route.ts
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { buildVideoScriptSystemPrompt, type Platform, estimateCost } from '@/lib/brand-prompt'
import { pickReferencesForReel } from '@/lib/image-picker'

// Claude can take 40-55s for a large brand profile + 4000-token script output.
// 120s gives comfortable headroom. Vercel Pro allows up to 300s; free/hobby cap is 60s.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Use the direct client (service role) instead of the SSR cookie-based client.
// This route is called both from the browser AND from n8n (no cookies) — the
// SSR adapter is redundant because we use the service role key which bypasses RLS entirely.
function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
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
  // Top-level catch: converts any unhandled exception into a JSON 500 with a
  // useful message. Without this, runtime errors produce a Vercel generic 500
  // with no diagnostic body, making n8n logs completely opaque.
  try {
  return await handleGenerateScript(req)
  } catch (fatal: any) {
    console.error('[generate-script] Unhandled exception:', fatal?.message || fatal)
    return NextResponse.json(
      { error: `Unhandled error in generate-script: ${fatal?.message || 'unknown'}` },
      { status: 500 }
    )
  }
}

async function handleGenerateScript(req: NextRequest) {
  const body      = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const item_id   = String(body.item_id || '').trim().slice(0, 36)
  const direction = String(body.direction || '').trim().slice(0, 1500)
  const duration  = Math.min(Math.max(parseInt(body.duration) || 15, 5), 15)
  const platform  = String(body.platform || 'instagram').trim().slice(0, 20) as Platform

  if (!client_id || !item_id) {
    return NextResponse.json({ error: 'client_id and item_id are required' }, { status: 400 })
  }

  const supabase = getSupabase()

  const [{ data: brand }, { data: existingItem }] = await Promise.all([
    supabase.from('brand_profiles').select('*').eq('client_id', client_id).single(),
    supabase.from('content_items').select('revision_notes').eq('id', item_id).single(),
  ])

  if (!brand) return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })

  // Prefer explicit body param (UI regenerate path); fall back to DB value (WF-GEN path)
  const revisionNotes = String(body.revision_notes || '').trim().slice(0, 1000)
    || (existingItem as any)?.revision_notes?.trim() || ''

  // Always use Claude for video scripts — brand voice quality is critical
  const systemPrompt = buildVideoScriptSystemPrompt(brand, platform, duration, direction || undefined)
  const revisionBlock = revisionNotes
    ? `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nREVISION INSTRUCTIONS — THIS IS A REVISED VERSION\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nThe previous version of this reel script was rejected. You MUST address ALL of the following feedback in your new output:\n\n${revisionNotes}\n\nDo not produce any content that ignores these points.`
    : ''
  const userPrompt = `Create a ${duration}-second reel script for ${platform}. Total shot duration must equal exactly ${duration} seconds. Return only the JSON object.${revisionBlock}`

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

  // Post-Claude validator: ElevenLabs v3 reads `:` `;` `( )` literally as spoken
  // characters. Claude sometimes bleeds these into spoken_line despite the rules.
  // This pass auto-rewrites them so the TTS engine never receives them.
  function sanitizeSpokenLine(text: string | null | undefined): string | null {
    if (!text || !String(text).trim()) return null
    return String(text)
      .replace(/\(([^)]{0,120})\)/g, '')   // strip ALL parentheticals
      .replace(/[:;]\s*/g, '. ')            // colon/semicolon → period + space
      .replace(/\s{2,}/g, ' ')             // collapse double spaces
      .trim() || null
  }

  const shots: any[] = Array.isArray(parsed.shots) ? parsed.shots : []

  // Apply spoken_line sanitisation to every shot
  const sanitizedShots = shots.map((s: any) => ({
    ...s,
    spoken_line: sanitizeSpokenLine(s.spoken_line),
  }))
  const voiceover = sanitizedShots
    .filter((s: any) => s.spoken_line && String(s.spoken_line).trim())
    .map((s: any) => String(s.spoken_line).trim())
    .join('\n\n')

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

  const cinematicDirectives = typeof parsed.cinematic_directives === 'string'
    ? parsed.cinematic_directives.trim().slice(0, 500)
    : null

  const visualContinuityAnchor = typeof parsed.visual_continuity_anchor === 'string'
    ? parsed.visual_continuity_anchor.trim().slice(0, 600)
    : null

  // Per-shot reference image picker — fires in parallel with DB write.
  // Results are merged into shots[] before persisting so generate-video can
  // read reference_image_ids directly from metadata.shots[i].
  let shotsWithRefs = sanitizedShots
  let coverImageIds: string[] = []
  try {
    if (visualContinuityAnchor && sanitizedShots.length > 0) {
      const reelPick = await pickReferencesForReel(
        client_id,
        sanitizedShots.map((s: any) => ({ order: s.order, visual_prompt: s.visual_prompt || '' })),
        visualContinuityAnchor,
      )
      shotsWithRefs = sanitizedShots.map((s: any) => {
        const ref = reelPick.shot_references.find((r) => r.shot_order === s.order)
        return {
          ...s,
          reference_image_ids:  ref?.image_ids  ?? [],
          reference_image_urls: ref?.image_urls ?? [],
          image_picker_reason:  ref?.picker_reason ?? null,
        }
      })
      coverImageIds = reelPick.cover_image_ids
    }
  } catch (pickErr: any) {
    console.warn('[generate-script] Reference picker failed (non-critical):', pickErr.message)
  }

  // Persist caption, hashtags, cover image, and video metadata to content item
  await supabase
    .from('content_items')
    .update({
      caption:      parsed.caption?.trim().slice(0, 2200) || null,
      hashtags:     Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : [],
      image_prompt: coverImagePrompt,
      metadata:     JSON.stringify({
        voiceover,
        shots:                    shotsWithRefs,
        voice_performance:        voicePerformance,
        voiceover_notes:          voiceoverNotes,
        cinematic_directives:     cinematicDirectives,
        visual_continuity_anchor: visualContinuityAnchor,
        cover_image_ids:          coverImageIds,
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
    shots:                    shotsWithRefs,
    voice_performance:        voicePerformance,
    voiceover_notes:          voiceoverNotes,
    cinematic_directives:     cinematicDirectives,
    visual_continuity_anchor: visualContinuityAnchor,
    caption:                  parsed.caption,
    hashtags:                 parsed.hashtags,
    cover_image_prompt:       coverImagePrompt,
    cost_eur:                 cost,
  })
}