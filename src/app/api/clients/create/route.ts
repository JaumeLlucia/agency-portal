import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getDefaultPlatforms } from '@/lib/tier-config'
import { parseBody, ClientCreateSchema } from '@/lib/validate'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: body, error: validationError } = await parseBody(request, ClientCreateSchema)
  if (validationError) return validationError

  const { name, industry, tier } = body

  const supabase = createServiceClient()
  const defaultPlatforms = getDefaultPlatforms(tier)

  const { data: client, error } = await supabase
    .from('clients')
    .insert({ name, industry: industry || null, tier, status: 'active', platforms: defaultPlatforms })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('brand_profiles').insert({ client_id: client.id })

  return NextResponse.json({ success: true, clientId: client.id })
}