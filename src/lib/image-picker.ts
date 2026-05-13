/**
 * src/lib/image-picker.ts
 *
 * Smart per-piece reference image selector.
 *
 * For each generated piece, Claude reads the brief and the brand's tagged
 * image library (brand_image_assets) and picks 0-3 most-relevant images.
 * The model router then uses the picked count to choose Kontext (2-3 refs)
 * vs Edit (1 ref) vs text-to-image (0 refs).
 *
 * Always-on assets (is_default=true, e.g. the brand logo) are auto-included.
 *
 * THESIS NOTE: This is the difference between "generic AI images" and
 * "brand-specific AI images". By giving fal.ai actual brand photos as
 * references, the output inherits the brand's real visual world — not just
 * a description of it.
 */

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'

export interface BrandImageAsset {
  id: string
  client_id: string
  url: string
  storage_path: string | null
  tags: string[]
  description: string | null
  is_default: boolean
  created_at: string
}

export interface PickerAsset {
  id: string
  url: string
  tags: string[]
  is_default: boolean
}

export interface PickerResult {
  ids: string[]
  urls: string[]
  reason: string
  total_available: number
  assets: PickerAsset[]
}

export interface PickerInput {
  client_id: string
  brief: string                  // direction / image_prompt / pillar text — what we want to generate
  content_type?: string          // post | carousel | reel — used to bias selection
  platform?: string
  max_picks?: number             // default 3
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  // Try array
  const aStart = clean.indexOf('[')
  const aEnd = clean.lastIndexOf(']')
  if (aStart !== -1 && aEnd !== -1 && aEnd > aStart) {
    try { return JSON.parse(clean.slice(aStart, aEnd + 1)) } catch {}
  }
  return null
}

/**
 * Picks 0-3 reference images for a given brief. Always returns; never throws
 * on AI failure — falls back to defaults + most-recent.
 */
export async function pickReferenceImages(input: PickerInput): Promise<PickerResult> {
  const { client_id, brief, content_type = 'post', platform = 'instagram' } = input
  const max_picks = Math.min(input.max_picks ?? 3, 3)

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const { data: assetsRaw } = await supabase
    .from('brand_image_assets')
    .select('*')
    .eq('client_id', client_id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false })

  const assets: BrandImageAsset[] = (assetsRaw as any[]) ?? []

  if (assets.length === 0) {
    return { ids: [], urls: [], reason: 'no brand assets in library', total_available: 0, assets: [] }
  }

  // Always include defaults (e.g. logo)
  const defaults = assets.filter((a) => a.is_default)
  const others = assets.filter((a) => !a.is_default)

  const toPickerAsset = (a: BrandImageAsset): PickerAsset => ({
    id: a.id, url: a.url, tags: a.tags, is_default: a.is_default,
  })

  // Trivial case — only 1 candidate total → return it
  if (assets.length <= 1) {
    return {
      ids: assets.map((a) => a.id),
      urls: assets.map((a) => a.url),
      reason: 'only one asset available',
      total_available: assets.length,
      assets: assets.map(toPickerAsset),
    }
  }

  // If no AI key, fall back to defaults + 1 most recent
  if (!process.env.ANTHROPIC_API_KEY) {
    const fallback = [...defaults, ...others.slice(0, max_picks - defaults.length)]
      .slice(0, max_picks)
    return {
      ids: fallback.map((a) => a.id),
      urls: fallback.map((a) => a.url),
      reason: 'fallback: no ANTHROPIC_API_KEY, used defaults + recent',
      total_available: assets.length,
      assets: fallback.map(toPickerAsset),
    }
  }

  // Skip Claude when there are <= max_picks non-default assets and tags are sparse
  // — there's nothing to pick from
  const tagsCovered = new Set<string>()
  others.forEach((a) => a.tags.forEach((t) => tagsCovered.add(t)))
  if (others.length <= max_picks && tagsCovered.size === 0) {
    const all = [...defaults, ...others].slice(0, max_picks)
    return {
      ids: all.map((a) => a.id),
      urls: all.map((a) => a.url),
      reason: 'few untagged assets — included all',
      total_available: assets.length,
      assets: all.map(toPickerAsset),
    }
  }

  // Build the picker prompt
  const candidateLines = others.map((a, i) => {
    const tags = a.tags.length > 0 ? a.tags.join(', ') : 'untagged'
    const desc = a.description ? ` — ${a.description}` : ''
    return `[${i + 1}] id=${a.id} | tags: ${tags}${desc}`
  }).join('\n')

  const defaultLine = defaults.length > 0
    ? `\nALWAYS-INCLUDED ASSETS (don't return these — they are auto-added):\n${defaults.map((a) => `  • id=${a.id} (${a.tags.join(', ') || 'default'})`).join('\n')}`
    : ''

  const remaining = max_picks - defaults.length

  const userPrompt = `You are an art director picking reference images for an AI image generator.

BRIEF (the image we are about to generate):
"""
${brief.slice(0, 1200)}
"""
Platform: ${platform} · Content type: ${content_type}
${defaultLine}

CANDIDATE BRAND ASSETS (pick at most ${remaining}):
${candidateLines}

Rules:
- Pick the ${remaining} most relevant assets to USE AS VISUAL REFERENCES while generating the new image.
- A relevant asset is one whose subject, setting, lighting, or style would help anchor the new image in this brand's real world.
- If nothing is clearly relevant, return an empty array — irrelevant references hurt more than they help.
- Output ONLY a JSON object, no prose: {"ids": ["uuid1", ...], "reason": "1 sentence why"}`

  let result: { ids: string[]; reason: string } = { ids: [], reason: 'no AI pick' }

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 300,
      messages: [{ role: 'user', content: userPrompt }],
    })
    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    const parsed = extractJSON(text)
    if (parsed && Array.isArray(parsed.ids)) {
      const validIds = new Set(others.map((a) => a.id))
      result.ids = parsed.ids
        .map((x: any) => String(x).trim())
        .filter((x: string) => validIds.has(x))
        .slice(0, remaining)
      result.reason = String(parsed.reason || '').slice(0, 280) || 'AI picked'
    }
  } catch (err: any) {
    console.error('[image-picker] Claude call failed:', err.message)
    result.reason = `AI failed: ${err.message?.slice(0, 200)}`
  }

  // Combine defaults + AI picks
  const pickedOthers = result.ids
    .map((id) => others.find((a) => a.id === id))
    .filter((a): a is BrandImageAsset => Boolean(a))

  const combined = [...defaults, ...pickedOthers].slice(0, max_picks)

  return {
    ids: combined.map((a) => a.id),
    urls: combined.map((a) => a.url),
    reason: result.reason,
    total_available: assets.length,
    assets: combined.map((a) => ({ id: a.id, url: a.url, tags: a.tags, is_default: a.is_default })),
  }
}

/**
 * Hydrates a pre-picked set of asset IDs into URLs (used when the caller
 * already knows which images to inject — e.g. operator override).
 */
export async function hydrateReferenceImages(
  client_id: string,
  ids: string[],
): Promise<{ ids: string[]; urls: string[]; assets: PickerAsset[] }> {
  if (!ids || ids.length === 0) return { ids: [], urls: [], assets: [] }
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
  const { data } = await supabase
    .from('brand_image_assets')
    .select('id, url, tags, is_default')
    .eq('client_id', client_id)
    .in('id', ids)

  const rows = (data as any[]) ?? []
  return {
    ids: rows.map((r) => r.id),
    urls: rows.map((r) => r.url),
    assets: rows.map((r) => ({ id: r.id, url: r.url, tags: r.tags ?? [], is_default: r.is_default ?? false })),
  }
}
