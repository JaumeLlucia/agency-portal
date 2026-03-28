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

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_SIZE_BYTES = 5 * 1024 * 1024 // 5MB

/**
 * Analyzes a reference image with Claude Vision to produce a brief
 * contextual description for use in content generation.
 */
async function analyzeReferenceImage(
  base64Data: string,
  mediaType: string
): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 300,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mediaType as any, data: base64Data },
          },
          {
            type: 'text',
            text: `Briefly describe what is shown in this image in 2-3 sentences. Focus on:
- The main subject (what/who is in the image)
- The setting or context
- Visual qualities (mood, colors, lighting)

This description will be used to help write social media content about this image. Be specific and concrete.`,
          },
        ],
      },
    ],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  return text.trim().slice(0, 400)
}

/**
 * POST /api/content/upload-reference-image
 *
 * Uploads an image to be used as visual reference for a specific content item.
 * The image is stored in Supabase Storage and analyzed with Claude Vision.
 * Returns the image URL, storage path, and analysis for client-side use.
 *
 * The caller should include returned data in the generate request as reference_images[].
 */
export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const client_id = String(formData.get('client_id') || '').trim().slice(0, 36)
  const item_id = String(formData.get('item_id') || '').trim().slice(0, 36) || null
  const file = formData.get('file') as File | null

  if (!client_id || !file) {
    return NextResponse.json({ error: 'client_id and file are required' }, { status: 400 })
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: 'Only JPEG, PNG, WebP, or GIF images are allowed' }, { status: 400 })
  }

  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'Image must be under 5MB' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const base64Data = buffer.toString('base64')
  const mediaType = file.type

  // Store under reference-images path
  const imageId = crypto.randomUUID()
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
  const storagePath = `reference-images/${client_id}/${imageId}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from('content-images')
    .upload(storagePath, buffer, { contentType: file.type, upsert: false })

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: publicUrlData } = supabase.storage
    .from('content-images')
    .getPublicUrl(storagePath)

  const imageUrl = publicUrlData.publicUrl

  // Analyze with Claude Vision
  let analysis = ''
  try {
    analysis = await analyzeReferenceImage(base64Data, mediaType)
  } catch (err: any) {
    console.error('Reference image analysis failed:', err.message)
  }

  const imageEntry = {
    id: imageId,
    url: imageUrl,
    storage_path: storagePath,
    analysis,
    uploaded_at: new Date().toISOString(),
  }

  // If item_id provided, persist to content_items.reference_images
  if (item_id) {
    const { data: existing } = await supabase
      .from('content_items')
      .select('reference_images')
      .eq('id', item_id)
      .single()

    const existingRefs: any[] = Array.isArray(existing?.reference_images) ? existing.reference_images : []
    const updatedRefs = [...existingRefs, imageEntry].slice(0, 5) // max 5 reference images

    await supabase
      .from('content_items')
      .update({ reference_images: updatedRefs, updated_at: new Date().toISOString() })
      .eq('id', item_id)
  }

  return NextResponse.json({ image: imageEntry })
}
