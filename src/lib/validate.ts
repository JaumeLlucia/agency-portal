/**
 * src/lib/validate.ts
 *
 * Shared Zod body parsing helper. Import and reuse from all POST routes
 * instead of duplicating validation logic.
 *
 * Usage:
 *   const { data, error } = await parseBody(request, MySchema)
 *   if (error) return error  // already a 400 NextResponse
 */

import { NextResponse, type NextRequest } from 'next/server'
import { z, type ZodSchema } from 'zod'

export { z }

export async function parseBody<T>(
  req: NextRequest,
  schema: ZodSchema<T>
): Promise<{ data: T; error: null } | { data: null; error: NextResponse }> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return {
      data: null,
      error: NextResponse.json({ error: 'Invalid JSON body', code: 'BAD_REQUEST' }, { status: 400 }),
    }
  }

  const result = schema.safeParse(raw)
  if (!result.success) {
    const message = result.error.issues
      .map((e) => `${e.path.join('.') || 'body'}: ${e.message}`)
      .join('; ')
    return {
      data: null,
      error: NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 }),
    }
  }

  return { data: result.data, error: null }
}

// ─── Reusable field schemas ────────────────────────────────────────────────

export const uuid = z.string().uuid('Must be a valid UUID')
export const shortText = (max = 200) => z.string().max(max).trim()
export const longText = (max = 2000) => z.string().max(max).trim()
export const optionalText = (max = 200) => z.string().max(max).trim().optional()
export const stringArray = (maxItems = 20, maxEach = 200) =>
  z.array(z.string().max(maxEach).trim()).max(maxItems).optional().default([])

// ─── Domain schemas ────────────────────────────────────────────────────────

export const ClientCreateSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200).trim(),
  industry: optionalText(100),
  tier: z.enum(['starter', 'growth', 'pro']),
  email: z.string().email('Must be a valid email').max(200).trim().optional(),
})

export const ClientUpdateSchema = z.object({
  name: optionalText(200),
  industry: optionalText(100),
  tier: z.enum(['starter', 'growth', 'pro']).optional(),
  status: z.enum(['active', 'inactive', 'paused']).optional(),
  email: z.string().email().max(200).trim().optional(),
  platforms: z.array(z.string().max(50)).max(10).optional(),
})

export const BrandProfileSchema = z.object({
  tagline: optionalText(200),
  mission: z.string().max(1000).trim().optional(),
  target_audience: z.string().max(1000).trim().optional(),
  brand_voice: stringArray(3, 50),
  words_to_avoid: stringArray(20, 50),
  content_pillars: stringArray(8, 100),
  visual_style: optionalText(100),
  primary_color: z.string().regex(/^#[0-9A-Fa-f]{3,6}$/).optional().default('#000000'),
  secondary_color: z.string().regex(/^#[0-9A-Fa-f]{3,6}$/).optional().default('#ffffff'),
  font_preference: optionalText(100),
  cta_preferences: stringArray(10, 200),
  competitors: stringArray(10, 100),
  forbidden_topics: stringArray(20, 200),
  platform_notes: z.string().max(2000).trim().optional(),
  website_url: z.string().url().max(500).optional().or(z.literal('')),
  visual_brief: z.string().max(5000).trim().optional(),
})

export const ContentGenerateSchema = z.object({
  client_id: uuid,
  platform: z.enum(['instagram', 'linkedin', 'tiktok', 'facebook']),
  content_type: z.enum(['post', 'story', 'reel', 'carousel']).default('post'),
  direction: z.string().max(2000).trim().optional(),
  item_id: uuid.optional(),
  pillar: optionalText(100),
  title: optionalText(200),
  is_hero: z.boolean().optional().default(false),
  reference_images: z.array(z.string().url().max(500)).max(3).optional().default([]),
  auto_image: z.boolean().optional().default(false),
  revision_notes: z.string().max(1000).trim().optional(),
})

export const ContentGenerateImageSchema = z.object({
  client_id: uuid,
  item_id: uuid,
  platform: z.string().max(50).optional(),
  content_type: z.string().max(50).optional(),
  image_prompt: z.string().max(2000).trim().optional(),
  slide_index: z.number().int().min(0).max(20).optional(),
})

export const CalendarGenerateSchema = z.object({
  client_id: uuid,
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM format').optional(),
  brief: z.string().max(2000).trim().optional(),
})

export const WebhookItemSchema = z.object({
  item_id: uuid,
})

export const WebhookCalendarReadySchema = z.object({
  calendar_id: uuid,
  client_id: uuid.optional(),
})

export const VideoAssemblyCompleteSchema = z.object({
  item_id: uuid,
  client_id: uuid.optional(),
  video_url: z.string().url().max(2000).optional(),
  error: z.string().max(500).optional(),
})

export const ContentGenerateImageSchema2 = z.object({
  client_id: uuid,
  item_id: uuid,
  platform: z.string().max(50).optional(),
  content_type: z.string().max(50).optional(),
  image_prompt: z.string().max(2000).trim().optional(),
  slide_index: z.number().int().min(0).max(20).optional(),
  tier: z.string().max(50).optional(),
  reference_image_ids: z.array(uuid).max(5).optional(),
})
