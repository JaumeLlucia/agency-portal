/**
 * POST /api/webhooks/process-queue
 *
 * Called by n8n every 5 minutes. Picks up pending_generation items and
 * generates full content (caption + image) for each one automatically.
 *
 * Processes up to 2 items per call to stay under Vercel's 60s timeout:
 *   - post / story / reel: caption + cover image → in_review
 *   - carousel: caption + slide text only → in_review (operator generates images from UI)
 *
 * This is the core of the automation: calendar items flow through daily-generate,
 * arrive here as pending_generation, and emerge as in_review for operator approval.
 *
 * THESIS NOTE: This route closes the automation gap between calendar scheduling
 * and the operator review queue — demonstrating fully hands-off content production.
 */

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { fal } from '@fal-ai/client'
import { timingSafeEqual } from 'crypto'
import {
  buildSystemPrompt,
  buildBrandedImagePrompt,
  buildNegativePrompt,
  type Platform,
  type ContentType,
} from '@/lib/brand-prompt'

fal.config({ credentials: process.env.FAL_API_KEY! })

const ASPECT_RATIOS: Record<string, string> = {
  instagram_post: 'square_hd',
  instagram_story: 'portrait_4_3',
  instagram_reel: 'portrait_16_9',
  instagram_carousel: 'square_hd',
  linkedin_post: 'landscape_4_3',
  facebook_post: 'landscape_4_3',
  tiktok_post: 'portrait_16_9',
  tiktok_carousel: 'portrait_16_9',
  tiktok_video: 'portrait_16_9',
  default: 'square_hd',
}

const FAL_MODEL = 'fal-ai/flux/schnell' // Fast, efficient Flux model for batch generation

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
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found in response')
}

async function generateCaption(
  item: Record<string, any>,
  brand: Record<string, any>
): Promise<{ caption: string; hashtags: string[]; image_prompt: string; metadata?: Record<string, any> }> {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  const systemPrompt = buildSystemPrompt(brand, item.platform as Platform, item.content_type as ContentType)
  const isCarousel = item.content_type === 'carousel'

  const jsonFormat = isCarousel
    ? `Return JSON:
{
  "caption": "post caption (max 300 chars)",
  "hashtags": ["tag1", "tag2"],
  "pillar": "pillar name",
  "visual_series_anchor": "2-3 sentences: shared environment, lighting, color palette, and photographic style for all 5 slides",
  "slides": [
    { "slide_number": 1, "headline": "Hook headline", "body": "1-2 sentences", "image_prompt": "slide-specific subject only" },
    { "slide_number": 2, "headline": "Slide 2", "body": "1-2 sentences", "image_prompt": "slide-specific subject only" },
    { "slide_number": 3, "headline": "Slide 3", "body": "1-2 sentences", "image_prompt": "slide-specific subject only" },
    { "slide_number": 4, "headline": "Slide 4", "body": "1-2 sentences", "image_prompt": "slide-specific subject only" },
    { "slide_number": 5, "headline": "CTA", "body": "Call to action", "image_prompt": "slide-specific subject only" }
  ]
}`
    : `Return JSON:
{
  "caption": "full caption text",
  "hashtags": ["tag1", "tag2", "tag3"],
  "image_prompt": "detailed, brand-specific visual description",
  "pillar": "content pillar name"
}`

  const userPrompt = [
    `Create a ${item.content_type} for ${item.platform}.`,
    item.pillar ? `Content pillar: ${item.pillar}.` : '',
    item.direction
      ? `\nExecute this creative brief through the lens of this brand's specific voice, visual identity, and approved style:\n${item.direction}`
      : '',
    `\n${jsonFormat}`,
  ].filter(Boolean).join(' ')

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: isCarousel ? 3000 : 1500,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  })

  const rawText = response.content[0].type === 'text' ? response.content[0].text : ''
  const parsed = extractJSON(rawText)

  const caption = String(parsed.caption || '').trim().slice(0, 2200)
  const hashtags = Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 30) : []
  const image_prompt = String(parsed.image_prompt || parsed.slides?.[0]?.image_prompt || '').trim().slice(0, 1000)
  const metadata = isCarousel
    ? { visual_series_anchor: parsed.visual_series_anchor || null, slides: parsed.slides || null }
    : undefined

  return { caption, hashtags, image_prompt, metadata }
}

async function generateAndStoreImage(
  imagePrompt: string,
  brand: Record<string, any>,
  item: Record<string, any>,
  supabase: ReturnType<typeof createServerClient>
): Promise<string | null> {
  try {
    const enrichedPrompt = buildBrandedImagePrompt(imagePrompt, brand, item.platform, item.content_type)
    const negativePrompt = buildNegativePrompt(brand)
    const ratioKey = `${item.platform}_${item.content_type}`
    const imageSize = ASPECT_RATIOS[ratioKey] || ASPECT_RATIOS.default

    const result: any = await fal.run(FAL_MODEL as any, {
      input: {
        prompt: enrichedPrompt,
        negative_prompt: negativePrompt,
        image_size: imageSize,
        num_images: 1,
        enable_safety_checker: true,
      },
    })

    // Try both response formats from fal.ai SDK
    const falUrl = result?.data?.images?.[0]?.url ?? result?.images?.[0]?.url
    if (!falUrl) {
      console.error(`process-queue: fal.ai returned no image for item ${item.id}. Result:`, JSON.stringify(result))
      return null
    }

    // Persist to Supabase Storage so the URL doesn't expire
    try {
      const imageRes = await fetch(falUrl)
      const buffer = Buffer.from(await imageRes.arrayBuffer())
      const filename = `${item.client_id}/${item.id}-auto-${Date.now()}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('content-images')
        .upload(filename, buffer, { contentType: 'image/jpeg', upsert: true })
      if (!uploadError) {
        const { data: publicUrl } = supabase.storage.from('content-images').getPublicUrl(filename)
        return publicUrl.publicUrl
      }
    } catch (err: any) {
      console.error(`process-queue: failed to upload image for item ${item.id}:`, err.message)
    }

    return falUrl
  } catch (err: any) {
    console.error(`process-queue: image generation failed for item ${item.id}:`, err.message)
    return null
  }
}

export async function POST(req: NextRequest) {
  if (!verifyWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await getSupabase()

  // Fetch up to 2 items — keeps total processing under 45s (safe Vercel margin)
  const { data: pendingItems, error } = await supabase
    .from('content_items')
    .select('id, client_id, platform, content_type, pillar, direction')
    .eq('status', 'pending_generation')
    .order('scheduled_at', { ascending: true })
    .limit(2)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!pendingItems || pendingItems.length === 0) {
    return NextResponse.json({ success: true, processed: 0, message: 'No items pending generation' })
  }

  let processed = 0
  let failed = 0
  const results: { id: string; status: string }[] = []

  for (const item of pendingItems) {
    try {
      // Fetch brand profile for this client
      const { data: brand } = await supabase
        .from('brand_profiles')
        .select('*')
        .eq('client_id', item.client_id)
        .single()

      if (!brand) {
        await supabase
          .from('content_items')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', item.id)
        results.push({ id: item.id, status: 'failed: no brand profile' })
        failed++
        continue
      }

      // Generate caption, hashtags, and image_prompt via Claude
      const { caption, hashtags, image_prompt, metadata } = await generateCaption(item, brand)

      // Generate cover image for non-carousel items (carousel images generated from UI per-slide)
      let image_url: string | null = null
      let image_model: string | null = null
      if (item.content_type !== 'carousel' && image_prompt) {
        image_url = await generateAndStoreImage(image_prompt, brand, item, supabase)
        if (image_url) image_model = 'fal-ai/flux/dev'
      }

      // Write generated content back to the existing content_item
      const updates: Record<string, any> = {
        caption,
        hashtags,
        image_prompt,
        ai_model: 'claude-sonnet-4-6',
        status: 'in_review',
        updated_at: new Date().toISOString(),
      }
      if (image_url) updates.image_url = image_url
      if (image_model) updates.image_model = image_model
      if (metadata) updates.metadata = JSON.stringify(metadata)

      await supabase.from('content_items').update(updates).eq('id', item.id)

      try {
        await supabase.from('generation_jobs').insert({
          client_id: item.client_id,
          item_id: item.id,
          job_type: `${item.platform}_${item.content_type}`,
          model: 'claude-sonnet-4-6',
          cost_eur: item.content_type === 'carousel' ? 0.008 : 0.027,
          status: 'completed',
          triggered_by: 'n8n',
        })
      } catch { /* non-critical */ }

      processed++
      results.push({ id: item.id, status: 'in_review' })
    } catch (err: any) {
      console.error(`process-queue: failed item ${item.id}:`, err.message)
      try {
        await supabase
          .from('content_items')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', item.id)
      } catch { /* ignore */ }
      results.push({ id: item.id, status: `failed: ${err.message}` })
      failed++
    }
  }

  return NextResponse.json({ success: true, processed, failed, results })
}
