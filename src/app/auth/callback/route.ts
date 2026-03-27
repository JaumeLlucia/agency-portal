import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const errorParam = searchParams.get('error')
  const errorDescription = searchParams.get('error_description')

  // Supabase sometimes returns an error directly in the callback URL
  if (errorParam) {
    const msg = errorDescription || errorParam
    console.error('Auth callback error from Supabase:', msg)
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(msg)}`
    )
  }

  if (!code) {
    // No code — could be an implicit-flow link that lands here without a code.
    // The login page's useEffect already handles hash-based access_token.
    // Redirect to login so that JS can pick it up.
    return NextResponse.redirect(`${origin}/login`)
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) =>
          cs.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          ),
      },
    }
  )

  const { data: { user }, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error || !user) {
    console.error('exchangeCodeForSession failed:', error?.message)
    // Common cause: PKCE verifier cookie missing (different browser / expired link).
    // Tell the user clearly so they can request a new link.
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent('Link expired or opened in a different browser. Please request a new one.')}`
    )
  }

  // Route: clients go to their portal, operators go to the dashboard
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('client_user_id', user.id)
    .single()

  return NextResponse.redirect(client ? `${origin}/portal` : `${origin}/dashboard`)
}
