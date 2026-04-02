/**
 * POST /api/webhooks/generate-calendar
 *
 * Called by n8n on the 1st of each month (workflow-1-monthly-calendar).
 * Uses Claude + the brand DNA card to generate 20 content ideas for the month,
 * then inserts them as draft content_items for operator review.
 *
 * Body: { client_id: string }
 * Returns: { success: true, items_created: N }
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { timingSafeEqual } from 'crypto'
import { buildBrandDNACard } from '@/lib/brand-prompt'

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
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
        setAll: (cs: { name: string; value: string; options: Record<string, unknown> }[]) =>
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('[')
  const end = clean.lastIndexOf(']')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON array found')
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const client_id = String(body.client_id || '').trim().slice(0, 36)

  if (!client_id) {
    return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  }

  const supabase = await getSupabase()

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  if (!brand) {
    return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })
  }

  const { data: client } = await supabase
    .from('clients')
    .select('name, tier')
    .eq('id', client_id)
    .single()

  // Build target month (next calendar month from today)
  const now = new Date()
  const targetMonth = now.getMonth() === 11
    ? `${now.getFullYear() + 1}-01`
    : `${now.getFullYear()}-${String(now.getMonth() + 2).padStart(2, '0')}`

  const [year, mon] = targetMonth.split('-').map(Number)
  const monthName = new Date(year, mon - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const brandDNA = buildBrandDNACard(brand)
  const platforms = brand.platforms?.join(', ') || 'instagram'

  // Fetch any campaign direction the client submitted for this month
  const { data: calendarRecord } = await supabase
    .from('content_calendars')
    .select('campaign_direction')
    .eq('client_id', client_id)
    .eq('month', targetMonth)
    .single()

  const campaignDirection = calendarRecord?.campaign_direction || null

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const campaignLine = campaignDirection
    ? `\n\nSPECIAL DIRECTION FOR ${monthName.toUpperCase()}:\n${campaignDirection}\nLet this direction inform at least 30% of the content ideas — weave it in naturally alongside the evergreen pillars.`
    : ''

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 6000,
    system: `You are a content strategist for ${client?.name || 'this brand'}.\n\n${brandDNA}`,
    messages: [{
      role: 'user',
      content: `Generate a content calendar for ${monthName}. Create exactly 20 content ideas spread across 4 weeks, using the brand's content pillars and voice.${campaignLine}

Distribute ideas across the brand's platforms (${platforms}). Mix content types: posts, carousels, reels.

These topic cards will be presented to the client for pre-approval before any content is produced. Each entry needs enough detail for the client to say yes or no with confidence. Write as a creative director briefing the team — specific, visual, and grounded in this brand's world.

Return ONLY a raw JSON array — no markdown, no explanation, just the array:
[
  {
    "week": 1,
    "day": "monday",
    "pillar": "content pillar name",
    "platform": "instagram",
    "content_type": "post",
    "title": "Short label for this piece — the angle or hook in 6-10 words",
    "direction": "4 sentences: (1) the specific angle or opening hook for this post, (2) the key message the audience should walk away with, (3) the visual scene or concept — what should the image or video show, and how should it feel, (4) the emotional tone this should hit — not just the brand voice adjectives, but what it should make the reader feel or do."
  }
]`,
    }],
  })

  const rawText = response.content[0].type === 'text' ? response.content[0].text : ''

  let ideas: any[]
  try {
    ideas = extractJSON(rawText)
    if (!Array.isArray(ideas)) throw new Error('Not an array')
  } catch {
    console.error('generate-calendar parse fail. Raw:', rawText.slice(0, 800))
    return NextResponse.json({ error: 'Failed to parse calendar from AI', raw: rawText.slice(0, 300) }, { status: 500 })
  }

  // Map week/day to a scheduled_at date within the target month
  const dayIndexMap: Record<string, number> = {
    monday: 1, tuesday: 2, wednesday: 3, thursday: 4,
    friday: 5, saturday: 6, sunday: 0,
  }

  const validContentTypes = ['post', 'story', 'reel', 'carousel']
  const validPlatforms = ['instagram', 'linkedin', 'tiktok', 'facebook']

  const sanitizedItems = ideas.slice(0, 20).map((idea: any) => {
    const week = Math.min(Math.max(parseInt(idea.week) || 1, 1), 4)
    const dayName = String(idea.day || 'monday').toLowerCase()
    const dayIndex = dayIndexMap[dayName] ?? 1

    // Calculate date: find the nth occurrence of dayIndex in the month
    const baseDate = new Date(year, mon - 1, 1 + (week - 1) * 7)
    const diff = (dayIndex - baseDate.getDay() + 7) % 7
    const scheduledDate = new Date(baseDate)
    scheduledDate.setDate(baseDate.getDate() + diff)
    // Clamp to the month
    if (scheduledDate.getMonth() !== mon - 1) {
      scheduledDate.setDate(scheduledDate.getDate() - 7)
    }

    // Sanitize platform and content_type — ensure they match database enums
    let platformVal = String(idea.platform || 'instagram').trim().toLowerCase()
    if (!validPlatforms.includes(platformVal)) {
      platformVal = 'instagram'  // Safe fallback
    }

    let contentType = String(idea.content_type || 'post').trim().toLowerCase()
    if (!validContentTypes.includes(contentType)) {
      contentType = 'post'  // Safe fallback
    }

    // Multi-platform: if brand has multiple platforms, publish the same piece to all of them.
    // The primary platform drives caption style and image framing; secondary ones are listed
    // in platforms[] so the publishing queue can push to all of them.
    const brandPlatforms: string[] = Array.isArray(brand.platforms) && brand.platforms.length > 1
      ? brand.platforms
      : [platformVal]

    return {
      id: crypto.randomUUID(),
      client_id,
      platform: platformVal,
      platforms: brandPlatforms,
      content_type: contentType,
      pillar: String(idea.pillar || '').trim().slice(0, 100),
      title: String(idea.title || '').trim().slice(0, 200),
      direction: String(idea.direction || '').trim().slice(0, 2000),
      scheduled_at: scheduledDate.toISOString(),
      // Draft — awaiting client pre-approval before any content is generated.
      // The process-queue only picks up 'pending_generation' items.
      status: 'draft',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  })

  const { error: insertError } = await supabase
    .from('content_items')
    .insert(sanitizedItems)

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // Create/update content_calendars summary record
  await supabase
    .from('content_calendars')
    .upsert({
      client_id,
      month: targetMonth,
      status: 'pending_review',
      item_count: sanitizedItems.length,
      generated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'client_id,month' })

  // Notify operator
  try {
    await supabase.from('operator_notifications').insert({
      type: 'calendar_ready',
      client_id,
      message: `Calendar ready for ${client?.name || client_id} — ${sanitizedItems.length} items for ${monthName}`,
      data: { month: targetMonth, item_count: sanitizedItems.length },
      read: false,
      created_at: new Date().toISOString(),
    })
  } catch { /* non-critical */ }

  return NextResponse.json({
    success: true,
    client_id,
    month: targetMonth,
    items_created: sanitizedItems.length,
  })
}
