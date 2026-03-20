/**
 * POST /api/brand/extract-learnings
 *
 * Analyzes a client's approved content history and extracts implicit
 * brand writing rules. These get written back to brand_profiles.learned_preferences
 * and brand_profiles.approved_examples.
 *
 * Called:
 * - Automatically from the PATCH /api/content/items/[item_id] route every 5 approvals
 * - From n8n weekly learning workflow
 * - Manually from the brand profile page
 *
 * The learning loop is the core of what makes this agency's content
 * improve over time and become impossible for clients to replicate elsewhere.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { timingSafeEqual } from 'crypto'

function verifyAccess(req: NextRequest): boolean {
  // Allow internal calls (from PATCH route) or n8n webhook calls
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return true // Dev mode
  const incoming = req.headers.get('x-webhook-secret') || ''
  try {
    return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
  } catch {
    return false
  }
}

async function getSupabase() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs: {name: string; value: string; options: Record<string, unknown>}[]) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const force = Boolean(body.force) // Allow forcing extraction regardless of count

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Get the last 10 approved content items for this client
  const { data: items } = await supabase
    .from('content_items')
    .select('id, caption, platform, content_type, pillar, hashtags, updated_at')
    .eq('client_id', client_id)
    .eq('status', 'approved')
    .order('updated_at', { ascending: false })
    .limit(10)

  if (!items || items.length < 3) {
    return NextResponse.json({
      skipped: true,
      reason: `Not enough approved content yet (${items?.length || 0} items, need at least 3)`,
    })
  }

  // Get current brand profile for context
  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('tagline, brand_voice, content_pillars, target_audience, last_learning_extraction')
    .eq('client_id', client_id)
    .single()

  // Skip if extraction ran in the last 24 hours (unless forced)
  if (!force && brand?.last_learning_extraction) {
    const lastRun = new Date(brand.last_learning_extraction)
    const hoursSince = (Date.now() - lastRun.getTime()) / (1000 * 60 * 60)
    if (hoursSince < 24) {
      return NextResponse.json({
        skipped: true,
        reason: `Learning extraction ran ${Math.round(hoursSince)}h ago. Next run in ${Math.round(24 - hoursSince)}h.`,
      })
    }
  }

  // Build the examples text for Claude to analyze
  const examplesText = (items as any[]).map((item: any, i: number) => {
    const lines = [
      `[Post ${i + 1}] Platform: ${item.platform} | Type: ${item.content_type}${item.pillar ? ` | Pillar: ${item.pillar}` : ''}`,
      `Caption: ${item.caption}`,
    ]
    if (item.hashtags?.length > 0) {
      lines.push(`Hashtags: ${item.hashtags.slice(0, 8).join(', ')}`)
    }
    return lines.join('\n')
  }).join('\n\n---\n\n')

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1000,
    messages: [{
      role: 'user',
      content: `You are analyzing approved social media content for a specific brand to extract their implicit writing style rules. These rules will be injected into future AI generation prompts to ensure consistency.

Brand declared voice: ${brand?.brand_voice?.join(', ') || 'not specified'}
Brand target audience: ${brand?.target_audience?.slice(0, 200) || 'not specified'}

APPROVED AND PUBLISHED POSTS (${items.length} most recent):
${examplesText}

Analyze these approved posts carefully. Extract SPECIFIC, ACTIONABLE writing rules that a copywriter must follow to match this brand's actual approved style — not generic advice, but rules specific to what you see in these posts.

Analyze:
1. How captions start (specific hook patterns you see repeated)
2. Sentence length and rhythm (short bursts? Long narrative? Mixed?)
3. Emoji usage (which types, how often, where in the caption)
4. Line break patterns (how they use white space)
5. Tone nuances beyond the declared voice adjectives
6. Hashtag patterns (niche vs broad, how many, positioning)
7. CTA style and placement
8. Any recurring phrases, formats, or structural patterns
9. What they NEVER do (based on consistent absences)
10. Platform-specific adaptations you observe

Return 6-10 specific rules as a numbered list. Each rule must be concrete enough that a copywriter could immediately apply it. No vague rules like "be authentic" — instead write "Always open with a question or a bold single-sentence claim, never with a descriptive scene-setting sentence."`
    }]
  })

  const learnings = response.content[0].type === 'text' ? response.content[0].text.trim() : ''

  if (!learnings) {
    return NextResponse.json({ error: 'Failed to extract learnings' }, { status: 500 })
  }

  // Build approved_examples: best 3 recent items per platform
  const platformMap: Record<string, typeof items[0]> = {}
  for (const item of items) {
    if (!platformMap[item.platform] && item.caption) {
      platformMap[item.platform] = item
    }
  }
  const approvedExamples = Object.values(platformMap).slice(0, 5).map(item => ({
    platform: item.platform,
    content_type: item.content_type,
    pillar: item.pillar,
    caption: item.caption?.slice(0, 400),
    hashtags: item.hashtags?.slice(0, 8),
  }))

  // Write everything back to brand_profiles
  const { error: updateError } = await supabase
    .from('brand_profiles')
    .update({
      learned_preferences: learnings,
      approved_examples: approvedExamples,
      last_learning_extraction: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('client_id', client_id)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    learnings,
    examples_updated: approvedExamples.length,
    items_analyzed: items.length,
  })
}