/**
 * src/lib/reel-director.ts
 *
 * Reel Director — Claude Opus 4.7 agent that converts a content brief and brand
 * profile into a complete Seedance 2.0 reel package.
 *
 * Single call returns everything needed to fire the fal.ai request:
 *  - master_prompt: fully crafted Seedance ref-to-video prompt
 *  - reference_image_ids: logo (always) + 0-2 contextual picks
 *  - caption, hashtags: ready for Instagram
 *  - voiceover_script: clean text for ElevenLabs (optional post-step)
 *  - music_mood, duration_seconds: Seedance audio/duration params
 */

import Anthropic from '@anthropic-ai/sdk'
import { buildBrandDNACard, buildVisualMoodBoard } from '@/lib/brand-prompt'
import { buildSeedancePromptingGuide } from '@/lib/seedance-prompting'

export interface ReelDirectorInput {
  brand: Record<string, any>
  item: {
    id: string
    client_id: string
    platform: string
    pillar?: string
    direction?: string
    title?: string
    revision_notes?: string
  }
  brandAssets: Array<{
    id: string
    url: string
    tags: string[]
    description: string | null
    is_default: boolean
  }>
  revisionNotes?: string
}

export interface ReelDirectorOutput {
  master_prompt: string
  reference_image_ids: string[]
  reference_image_urls: string[]
  caption: string
  hashtags: string[]
  voiceover_script: string
  music_mood: string
  duration_seconds: number
  picker_reason: string
}

function extractJSON(text: string): any {
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try { return JSON.parse(clean) } catch {}
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start !== -1 && end !== -1 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)) } catch {}
  }
  throw new Error('No valid JSON found in Reel Director response')
}

export async function runReelDirector(input: ReelDirectorInput): Promise<ReelDirectorOutput> {
  const { brand, item, brandAssets, revisionNotes } = input

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  // ── Build asset context for Claude ──────────────────────────────────────────
  const defaults = brandAssets.filter((a) => a.is_default)
  const contextuals = brandAssets.filter((a) => !a.is_default)

  const assetIndex = brandAssets.map((a, i) => {
    const tags = a.tags.length > 0 ? a.tags.join(', ') : 'untagged'
    const desc = a.description ? ` — ${a.description}` : ''
    const isDefault = a.is_default ? ' [LOGO — always include]' : ''
    return `[${i + 1}] id=${a.id} | tags: ${tags}${desc}${isDefault}`
  }).join('\n')

  // ── System prompt ────────────────────────────────────────────────────────────
  const systemPrompt = `You are a senior creative director at a boutique social media agency. Your specialty is directing short-form video reels for brands on Instagram — creating prompts that result in visually stunning, on-brand 15-second videos using AI generation (Seedance 2.0).

You think like a cinematographer and a brand strategist simultaneously. Every reel you direct has a clear emotional arc, uses the brand's real visual world, and earns attention in the first 2 seconds.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
BRAND BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${buildBrandDNACard(brand)}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
VISUAL BRAND DIRECTION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${buildVisualMoodBoard(brand)}

${buildSeedancePromptingGuide()}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
OUTPUT SCHEMA
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Respond with ONLY a valid JSON object — no prose before or after.

{
  "master_prompt": "The complete Seedance 2.0 reference-to-video prompt following the structure from the guide above. 200-500 words. Covers reference role assignments, 3-beat arc, brand visual signature, audio direction, and technical requirements.",
  "reference_image_ids": ["uuid-of-logo-always", "uuid-of-contextual-if-relevant"],
  "picker_reason": "One sentence explaining which assets were selected and why.",
  "caption": "Instagram caption. On-brand voice. Hook in first line. CTA at end. 100-180 words.",
  "hashtags": ["hashtag1", "hashtag2"],
  "voiceover_script": "The words spoken aloud across the full reel, written as clean prose for a voice actor. No camera directions. No colons or semicolons — use em-dashes and periods instead. Natural speech rhythm. 40-80 words for a 15s reel. null if this reel should be music-only.",
  "music_mood": "One of the Seedance audio mood phrases from the guide",
  "duration_seconds": 15
}`

  // ── User prompt ──────────────────────────────────────────────────────────────
  const revisionBlock = revisionNotes?.trim()
    ? `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nREVISION INSTRUCTIONS — MUST ADDRESS ALL\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n${revisionNotes}\n`
    : ''

  const assetBlock = brandAssets.length > 0
    ? `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nAVAILABLE BRAND ASSETS\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nLogo assets (is_default=true) must ALWAYS appear in reference_image_ids.\nContextual assets: pick the 1-2 most visually relevant for this specific brief.\nMax 3 references total (logo + up to 2 contextual).\n\n${assetIndex}`
    : '\nNo brand assets uploaded — do not include any reference_image_ids.'

  const userPrompt = `Direct a 15-second Instagram Reel for the following brief.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONTENT BRIEF
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Title: ${item.title || '(untitled)'}
Pillar: ${item.pillar || 'Brand'}
Direction: ${item.direction || 'No additional direction provided.'}
Platform: ${item.platform || 'instagram'}
${revisionBlock}${assetBlock}

Write the master_prompt, pick references, write caption + hashtags, draft voiceover_script.
Remember: logo assets always go in reference_image_ids. Max 3 references total.`

  // ── Vision inputs — pass all brand asset URLs for Claude to see ──────────────
  const visionContent: Anthropic.MessageParam['content'] = []

  // Add brand asset images for Claude to see visually
  const assetsWithUrls = brandAssets.filter((a) => a.url?.startsWith('http'))
  for (const asset of assetsWithUrls.slice(0, 5)) {
    try {
      const res = await fetch(asset.url)
      if (res.ok) {
        const buffer = Buffer.from(await res.arrayBuffer())
        const base64 = buffer.toString('base64')
        const contentType = res.headers.get('content-type') || 'image/jpeg'
        const mediaType = (contentType.includes('png') ? 'image/png'
          : contentType.includes('webp') ? 'image/webp'
          : 'image/jpeg') as 'image/jpeg' | 'image/png' | 'image/webp'
        const tags = asset.tags.length > 0 ? asset.tags.join(', ') : 'brand asset'
        const defaultLabel = asset.is_default ? ' [LOGO]' : ''
        visionContent.push({
          type: 'text',
          text: `Brand asset${defaultLabel} (id=${asset.id}, tags: ${tags}):`,
        })
        visionContent.push({
          type: 'image',
          source: { type: 'base64', media_type: mediaType, data: base64 },
        })
      }
    } catch {
      // Skip assets that can't be fetched
    }
  }

  visionContent.push({ type: 'text', text: userPrompt })

  // ── Call Claude Opus 4.7 ─────────────────────────────────────────────────────
  const response = await client.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 2048,
    system: systemPrompt,
    messages: [{ role: 'user', content: visionContent }],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const parsed = extractJSON(text)

  // ── Validate and hydrate reference IDs → URLs ────────────────────────────────
  const validIdSet = new Set(brandAssets.map((a) => a.id))
  const defaultIds = defaults.map((a) => a.id)

  let pickedIds: string[] = Array.isArray(parsed.reference_image_ids)
    ? parsed.reference_image_ids
        .map((x: any) => String(x).trim())
        .filter((x: string) => validIdSet.has(x))
    : []

  // Always guarantee logo is first in the list
  const pickedWithoutDefaults = pickedIds.filter((id) => !defaultIds.includes(id))
  const finalIds = [...defaultIds, ...pickedWithoutDefaults].slice(0, 3)

  const idToUrl = new Map(brandAssets.map((a) => [a.id, a.url]))
  const finalUrls = finalIds.map((id) => idToUrl.get(id)).filter(Boolean) as string[]

  return {
    master_prompt:        String(parsed.master_prompt || '').trim(),
    reference_image_ids:  finalIds,
    reference_image_urls: finalUrls,
    caption:              String(parsed.caption || '').trim(),
    hashtags:             Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map((h: any) => String(h).replace(/^#/, '').trim()).filter(Boolean).slice(0, 30)
      : [],
    voiceover_script:     parsed.voiceover_script ? String(parsed.voiceover_script).trim() : '',
    music_mood:           String(parsed.music_mood || 'upbeat acoustic guitar, warm and energetic'),
    duration_seconds:     typeof parsed.duration_seconds === 'number' ? parsed.duration_seconds : 15,
    picker_reason:        String(parsed.picker_reason || 'Reel Director selected references').slice(0, 280),
  }
}
