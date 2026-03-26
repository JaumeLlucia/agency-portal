// src/app/api/content/upload-audio/route.ts
// Accepts a multipart audio file upload (MP3, WAV, M4A).
// Stores in Supabase Storage content-videos bucket.
// Used as manual voiceover fallback when TTS quality is insufficient.

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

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

const ALLOWED_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/m4a', 'audio/mp4', 'audio/ogg']
const MAX_SIZE_MB   = 25

export async function POST(req: NextRequest) {
  const formData  = await req.formData()
  const file      = formData.get('file') as File | null
  const client_id = String(formData.get('client_id') || '').trim().slice(0, 36)
  const item_id   = String(formData.get('item_id')   || '').trim().slice(0, 36)

  if (!file)      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
  if (!client_id) return NextResponse.json({ error: 'client_id is required' }, { status: 400 })
  if (!item_id)   return NextResponse.json({ error: 'item_id is required' }, { status: 400 })

  // Validate type
  if (!ALLOWED_TYPES.includes(file.type) && !file.name.match(/\.(mp3|wav|m4a|ogg)$/i)) {
    return NextResponse.json({ error: 'File must be MP3, WAV, M4A, or OGG' }, { status: 400 })
  }

  // Validate size
  if (file.size > MAX_SIZE_MB * 1024 * 1024) {
    return NextResponse.json({ error: `File too large — max ${MAX_SIZE_MB}MB` }, { status: 400 })
  }

  const buffer   = Buffer.from(await file.arrayBuffer())
  const ext      = file.name.split('.').pop()?.toLowerCase() || 'mp3'
  const filename = `${client_id}/${item_id}-voiceover-manual.${ext}`

  const supabase = await getSupabase()

  const { error: uploadError } = await supabase.storage
    .from('content-videos')
    .upload(filename, buffer, {
      contentType: file.type || 'audio/mpeg',
      upsert:      true,
    })

  if (uploadError) {
    return NextResponse.json({ error: `Upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const { data: pub } = supabase.storage.from('content-videos').getPublicUrl(filename)

  // Persist voiceover_url to content_items
  await supabase
    .from('content_items')
    .update({ voiceover_url: pub.publicUrl, updated_at: new Date().toISOString() })
    .eq('id', item_id)

  return NextResponse.json({
    voiceover_url: pub.publicUrl,
    filename,
    size_kb: Math.round(file.size / 1024),
    source:  'manual_upload',
  })
}