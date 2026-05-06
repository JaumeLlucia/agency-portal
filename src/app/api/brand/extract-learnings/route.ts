/**
 * POST /api/brand/extract-learnings
 *
 * Analyzes a client's approved content history and extracts implicit
 * brand writing and visual rules. Writes back to brand_profiles.learned_preferences
 * and brand_profiles.approved_examples.
 *
 * Called:
 * - Automatically from PATCH /api/content/items/[item_id] every 5 approvals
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

async function verifyAccess(req: NextRequest): Promise<boolean> {
  const secret = process.env.WEBHOOK_SECRET
  const incoming = req.headers.get('x-webhook-secret') || ''

  // Path 1: webhook secret (n8n and server-to-server calls)
  if (incoming) {
    if (!secret) return process.env.NODE_ENV === 'development'
    try {
      return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
    } catch {
      return false
    }
  }

  // Path 2: authenticated browser session (operator triggering from UI)
  // Uses anon key — only validates the session token, not DB access
  try {
    const cookieStore = await cookies()
    const anonSupabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
    )
    const { data: { user } } = await anonSupabase.auth.getUser()
    return !!user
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
  if (!await verifyAccess(req)) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const force = Boolean(body.force)

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  // Fetch approved items with full context including engagement metrics and image prompts
  const { data: items } = await supabase
    .from('content_items')
    .select('id, caption, platform, content_type, pillar, hashtags, image_prompt, updated_at, engagement_rate, likes')
    .eq('client_id', client_id)
    .eq('status', 'approved')
    .order('updated_at', { ascending: false })
    .limit(20)

  if (!items || items.length < 3) {
    return NextResponse.json({
      skipped: true,
      reason: `Not enough approved content yet (${items?.length || 0} items, need at least 3)`,
    })
  }

  // Fetch rejected/revision-requested items for contrast analysis
  const { data: rejectedItems } = await supabase
    .from('content_items')
    .select('id, caption, platform, content_type, revision_notes, updated_at')
    .eq('client_id', client_id)
    .eq('status', 'revision_requested')
    .not('revision_notes', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(8)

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

  // Build examples text — sort by engagement so best-performing posts appear first
  const sortedItems = [...(items as any[])].sort(
    (a, b) => (b.engagement_rate || 0) - (a.engagement_rate || 0)
  )

  const examplesText = sortedItems.slice(0, 15).map((item: any, i: number) => {
    const lines = [
      `[Post ${i + 1}] Platform: ${item.platform} | Type: ${item.content_type}${item.pillar ? ` | Pillar: ${item.pillar}` : ''}${item.engagement_rate ? ` | Engagement: ${(item.engagement_rate * 100).toFixed(1)}%` : ''}`,
      `Caption: ${item.caption}`,
    ]
    if (item.hashtags?.length > 0) {
      lines.push(`Hashtags: ${item.hashtags.slice(0, 8).join(', ')}`)
    }
    if (item.image_prompt) {
      lines.push(`Image prompt used: ${item.image_prompt.slice(0, 200)}`)
    }
    return lines.join('\n')
  }).join('\n\n---\n\n')

  const rejectionText = (rejectedItems as any[] || []).map((item: any, i: number) => {
    return [
      `[Rejected ${i + 1}] Platform: ${item.platform} | Type: ${item.content_type}`,
      `Caption: ${item.caption?.slice(0, 250)}`,
      `Rejection reason: ${item.revision_notes}`,
    ].join('\n')
  }).join('\n\n---\n\n')

  let response: any
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await anthropic.messages.create({
          model: 'claude-sonnet-4-6',
          max_tokens: 1200,
          messages: [{
            role: 'user',
            content: `You are a brand intelligence analyst studying approved and rejected social media content to extract the implicit style rules of a specific brand. These rules will be injected into every future AI generation prompt — so they must be specific, actionable, and rooted in what you actually observe.

Brand declared voice: ${brand?.brand_voice?.join(', ') || 'not specified'}
Brand target audience: ${brand?.target_audience?.slice(0, 200) || 'not specified'}

━━━ APPROVED CONTENT (${sortedItems.slice(0, 15).length} posts, sorted by engagement rate) ━━━

${examplesText}

${rejectionText ? `━━━ REJECTED / REVISION-REQUESTED CONTENT (what did NOT pass) ━━━\n\n${rejectionText}` : ''}

Analyze carefully. Extract SPECIFIC, ACTIONABLE rules that a copywriter and visual director must follow to match this brand's actual approved style.

Analyze these dimensions:
1. How captions open — specific hook patterns repeated across approved posts
2. Sentence length and rhythm — short punchy bursts? flowing narrative? mixed?
3. Emoji usage — which types, frequency, placement in the caption
4. Line break strategy — how they use white space for readability
5. Tone nuances beyond the declared voice adjectives — what does it actually sound like?
6. Hashtag patterns — niche vs broad, quantity, where placed
7. CTA style and placement — direct or soft? beginning, middle, or end?
8. Recurring phrases, formats, or structural templates
9. What they NEVER do — consistent absences across all approved posts
10. Platform-specific adaptations you observe
${items.some((i: any) => i.image_prompt) ? '11. Visual patterns from image prompts — subject types, settings, lighting, mood descriptors that recur across approved posts\n12. What visual approaches appear in rejections (if any) — elements to avoid' : ''}
${rejectedItems && rejectedItems.length > 0 ? '13. From rejection feedback — specific tones, elements, or structures that were explicitly flagged' : ''}

Return 8–12 specific rules as a numbered list. Each rule must be:
- Concrete enough to apply immediately (not "be authentic" — instead "Open with a specific observation or question tied to the reader's daily experience, never with a brand announcement")
- Grounded in what you actually observed in the data, not generic best practices
- In second person ("Use", "Avoid", "Always", "Never", "Prefer")`,
          }]
        })
        break
      } catch (err: any) {
        const status = err.status || err.response?.status
        if (![429, 500, 502, 503, 504, 529].includes(status) || attempt === 2) {
          throw err
        }
        const delay = Math.pow(2, attempt) * 1000
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  } catch (err: any) {
    const status = err.status || err.response?.status || 500
    const message = err.error?.message || err.message || 'API call failed'
    return NextResponse.json({ error: `Brand learning extraction failed: ${message}` }, { status })
  }

  const learnings = response.content[0].type === 'text' ? response.content[0].text.trim() : ''

  if (!learnings) {
    return NextResponse.json({ error: 'Failed to extract learnings' }, { status: 500 })
  }

  // Build approved_examples: pick best post per platform, weighted by engagement
  const platformMap: Record<string, any> = {}
  for (const item of sortedItems) {
    // sortedItems is already sorted by engagement desc, so first match per platform = best performer
    if (!platformMap[item.platform] && item.caption) {
      platformMap[item.platform] = item
    }
  }
  const approvedExamples = Object.values(platformMap).slice(0, 5).map((item: any) => ({
    platform: item.platform,
    content_type: item.content_type,
    pillar: item.pillar,
    caption: item.caption?.slice(0, 400),
    hashtags: item.hashtags?.slice(0, 8),
    engagement_rate: item.engagement_rate || null,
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
    rejections_analyzed: rejectedItems?.length || 0,
    top_example_engagement: approvedExamples[0]?.engagement_rate
      ? `${(approvedExamples[0].engagement_rate * 100).toFixed(1)}%`
      : null,
  })
}
