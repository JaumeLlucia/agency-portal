/**
 * POST /api/brand/enrich-from-url
 *
 * Fetches a client's website or social media page and extracts brand intelligence
 * using Claude. Enriches the brand profile with real brand language, messaging,
 * and vocabulary — without overwriting fields the operator has already set.
 *
 * Called from the brand profile page when operator clicks "Enrich from website".
 * Can also be called by n8n on new client creation.
 */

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
  const url = String(body.url || '').trim().slice(0, 500)
  const overwrite = Boolean(body.overwrite) // If true, overwrites existing fields

  if (!client_id || !url) {
    return NextResponse.json({ error: 'client_id and url are required' }, { status: 400 })
  }

  // Validate URL format and block private/internal hosts (SSRF prevention)
  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Invalid protocol')
  } catch {
    return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 })
  }
  const hostname = parsedUrl.hostname.toLowerCase()
  const isPrivateHost =
    hostname === 'localhost' ||
    /^127\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
    hostname === '169.254.169.254' ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local')
  if (isPrivateHost) {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
  }

  // Fetch the page content
  let pageContent = ''
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Upgrade-Insecure-Requests': '1',
      },
      signal: AbortSignal.timeout(12000),
    })

    if (!res.ok) {
      return NextResponse.json({ error: `Could not fetch URL (status ${res.status})` }, { status: 400 })
    }

    const html = await res.text()

    // Strip HTML tags, scripts, styles — extract readable text
    pageContent = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, ' ')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 10000) // Cap at 10k chars for Claude context

  } catch (err: any) {
    return NextResponse.json({ error: `Failed to fetch URL: ${err.message}` }, { status: 400 })
  }

  if (pageContent.length < 100) {
    return NextResponse.json({ error: 'Could not extract meaningful content from this URL' }, { status: 400 })
  }

  const supabase = await getSupabase()
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1500,
    messages: [{
      role: 'user',
      content: `You are a brand strategist analyzing a company's website to extract brand intelligence for a content agency. 

URL: ${url}

PAGE CONTENT:
${pageContent}

Extract brand intelligence and return ONLY a valid JSON object (no markdown, no explanation):
{
  "tagline": "their main value proposition or tagline if clearly present, or null",
  "mission": "their mission, what they stand for, or core values if mentioned, or null",
  "target_audience": "description of who their customers are based on language, imagery cues, and messaging — be specific about demographics, desires, pain points",
  "brand_voice_hints": ["3-5 adjectives that accurately describe the tone of their actual writing on this page"],
  "key_messages": ["3-5 core messages or value claims they repeat — use their exact language"],
  "native_vocabulary": ["15-20 specific words, phrases, or expressions that feel native to this brand — the language they use that a copywriter should adopt"],
  "content_themes": ["5-7 topics this brand could regularly post about based on their business, audience, and what they care about"],
  "products_or_services": "concise description of what they offer",
  "tone_notes": "specific observations about how they write — sentence length, formality level, use of questions, any distinctive patterns",
  "visual_cues": "any visual style hints you can infer from the page content (e.g. mentions of colors, imagery described, design language referenced)"
}`
    }]
  })

  const rawText = response.content[0].type === 'text' ? response.content[0].text : ''

  let extracted: any
  try {
    const clean = rawText.replace(/```json|```/g, '').trim()
    const start = clean.indexOf('{')
    const end = clean.lastIndexOf('}')
    extracted = JSON.parse(clean.slice(start, end + 1))
  } catch {
    return NextResponse.json({ error: 'Failed to parse extraction result', raw: rawText.slice(0, 300) }, { status: 500 })
  }

  // Get existing brand profile to decide what to update
  const { data: existing } = await supabase
    .from('brand_profiles')
    .select('*')
    .eq('client_id', client_id)
    .single()

  const updates: Record<string, any> = {
    website_url: url,
    updated_at: new Date().toISOString(),
  }

  // Only fill empty fields unless overwrite=true
  if ((overwrite || !existing?.tagline) && extracted.tagline) {
    updates.tagline = String(extracted.tagline).trim().slice(0, 200)
  }
  if ((overwrite || !existing?.mission) && extracted.mission) {
    updates.mission = String(extracted.mission).trim().slice(0, 1000)
  }
  if ((overwrite || !existing?.target_audience) && extracted.target_audience) {
    updates.target_audience = String(extracted.target_audience).trim().slice(0, 1000)
  }
  if ((overwrite || !existing?.brand_voice?.length) && extracted.brand_voice_hints?.length > 0) {
    updates.brand_voice = extracted.brand_voice_hints.slice(0, 3).map((v: string) => String(v).trim())
  }
  if ((overwrite || !existing?.content_pillars?.length) && extracted.content_themes?.length > 0) {
    updates.content_pillars = extracted.content_themes.slice(0, 6).map((t: string) => String(t).trim())
  }

  // Always build a rich platform_notes entry from the extraction
  // This is the vocabulary and tone intelligence that makes every prompt better
  const enrichmentBlock = [
    `[Website enrichment — ${new Date().toLocaleDateString('en-GB')}]`,
    extracted.products_or_services ? `Products/services: ${extracted.products_or_services}` : null,
    extracted.key_messages?.length ? `Core messages: ${extracted.key_messages.join(' | ')}` : null,
    extracted.native_vocabulary?.length ? `Native brand vocabulary (use these words): ${extracted.native_vocabulary.join(', ')}` : null,
    extracted.tone_notes ? `Tone observations: ${extracted.tone_notes}` : null,
    extracted.visual_cues ? `Visual cues: ${extracted.visual_cues}` : null,
  ].filter(Boolean).join('\n')

  updates.platform_notes = existing?.platform_notes
    ? `${existing.platform_notes}\n\n${enrichmentBlock}`
    : enrichmentBlock

  // Apply updates
  const { error: updateError } = await supabase
    .from('brand_profiles')
    .update(updates)
    .eq('client_id', client_id)

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    extracted,
    fields_updated: Object.keys(updates).filter(k => k !== 'updated_at'),
    overwrite_mode: overwrite,
  })
}