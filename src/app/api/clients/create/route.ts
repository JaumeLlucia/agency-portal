import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { getDefaultPlatforms } from '@/lib/tier-config'
import { parseBody, ClientCreateSchema } from '@/lib/validate'

export async function POST(request: NextRequest) {
  const { data: body, error: validationError } = await parseBody(request, ClientCreateSchema)
  if (validationError) return validationError

  const { name, industry, tier, email } = body

  const cookieStore = await cookies()
  const supabase = createServerClient(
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

  const defaultPlatforms = getDefaultPlatforms(tier)

  const { data: client, error } = await supabase
    .from('clients')
    .insert({ name, industry: industry || null, tier, status: 'active', platforms: defaultPlatforms })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await supabase.from('brand_profiles').insert({ client_id: client.id })

  if (email) {
    const { data, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/auth/callback`,
    })
    if (!inviteError && data?.user) {
      await supabase.from('clients').update({ client_user_id: data.user.id }).eq('id', client.id)
    }
  }

  return NextResponse.json({ success: true, clientId: client.id })
}