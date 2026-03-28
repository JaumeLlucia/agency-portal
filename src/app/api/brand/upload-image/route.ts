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

const IMAGE_LABELS = ['Logo', 'Product', 'Interior', 'Exterior', 'Team', 'Packaging', 'Campaign', 'Other']

/**
 * Calls Claude Vision to analyze a brand image and produce a detailed
 * photographic description useful for AI content generation.
 */
async function analyzeImageWithClaude(
  base64Data: string,
  mediaType: string,
  label: string
): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 500,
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
            text: `You are a brand consultant and art director analyzing a visual asset for a client brand.

This image is labeled as: "${label}"

Analyze this image and produce a concise but rich description covering:
1. What is shown (subject, objects, people, setting)
2. Visual style (modern/rustic/minimal/bold/warm/cool etc.)
3. Color palette (be specific — "deep navy, warm cream, terracotta" not just "blue")
4. Lighting quality and character (warm/cool, soft/dramatic, natural/artificial)
5. Mood and atmosphere the image communicates
6. Any distinctive brand elements visible (logos, signage, product packaging, interiors)
7. Photography/design style (documentary, editorial, lifestyle, product shot etc.)

Keep it factual and specific. This description will be used by an AI to generate consistent brand content. Write in plain prose, 3-5 sentences max.`,
          },
        ],
      },
    ],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  return text.trim().slice(0, 800)
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabase()

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const client_id = String(formData.get('client_id') || '').trim().slice(0, 36)
  const label = String(formData.get('label') || 'Other').trim().slice(0, 50)
  const file = formData.get('file') as File | null

  if (!client_id || !file) {
    return NextResponse.json({ error: 'client_id and file are required' }, { status: 400 })
  }

  if (!IMAGE_LABELS.includes(label)) {
    return NextResponse.json({ error: `Invalid label. Use one of: ${IMAGE_LABELS.join(', ')}` }, { status: 400 })
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: 'Only JPEG, PNG, WebP, or GIF images are allowed' }, { status: 400 })
  }

  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'Image must be under 5MB' }, { status: 400 })
  }

  // Read file buffer
  const buffer = Buffer.from(await file.arrayBuffer())
  const base64Data = buffer.toString('base64')
  const mediaType = file.type

  // Upload to Supabase Storage
  const imageId = crypto.randomUUID()
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
  const storagePath = `brand-assets/${client_id}/${imageId}.${ext}`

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
    analysis = await analyzeImageWithClaude(base64Data, mediaType, label)
  } catch (err: any) {
    console.error('Claude Vision analysis failed:', err.message)
    // Non-fatal — we still store the image, just without analysis
  }

  // Fetch current brand profile and append to brand_images
  const { data: brand, error: brandError } = await supabase
    .from('brand_profiles')
    .select('brand_images')
    .eq('client_id', client_id)
    .single()

  if (brandError && brandError.code !== 'PGRST116') {
    return NextResponse.json({ error: 'Brand profile not found' }, { status: 404 })
  }

  const existingImages: any[] = Array.isArray(brand?.brand_images) ? brand.brand_images : []

  const newImage = {
    id: imageId,
    url: imageUrl,
    storage_path: storagePath,
    label,
    analysis,
    uploaded_at: new Date().toISOString(),
  }

  const updatedImages = [...existingImages, newImage]

  const { error: updateError } = await supabase
    .from('brand_profiles')
    .update({ brand_images: updatedImages, updated_at: new Date().toISOString() })
    .eq('client_id', client_id)

  if (updateError) {
    return NextResponse.json({ error: `Profile update failed: ${updateError.message}` }, { status: 500 })
  }

  return NextResponse.json({ image: newImage })
}

export async function DELETE(req: NextRequest) {
  const supabase = await getSupabase()
  const body = await req.json()

  const client_id = String(body.client_id || '').trim().slice(0, 36)
  const image_id = String(body.image_id || '').trim().slice(0, 36)

  if (!client_id || !image_id) {
    return NextResponse.json({ error: 'client_id and image_id are required' }, { status: 400 })
  }

  const { data: brand } = await supabase
    .from('brand_profiles')
    .select('brand_images')
    .eq('client_id', client_id)
    .single()

  const existingImages: any[] = Array.isArray(brand?.brand_images) ? brand.brand_images : []
  const toDelete = existingImages.find((img: any) => img.id === image_id)

  if (!toDelete) {
    return NextResponse.json({ error: 'Image not found' }, { status: 404 })
  }

  // Remove from storage
  if (toDelete.storage_path) {
    await supabase.storage
      .from('content-images')
      .remove([toDelete.storage_path])
  }

  const updatedImages = existingImages.filter((img: any) => img.id !== image_id)

  await supabase
    .from('brand_profiles')
    .update({ brand_images: updatedImages, updated_at: new Date().toISOString() })
    .eq('client_id', client_id)

  return NextResponse.json({ success: true })
}
