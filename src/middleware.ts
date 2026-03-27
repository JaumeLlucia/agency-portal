/**
 * Next.js middleware — auth routing
 *
 * Rules:
 * - /portal/* → requires Supabase session (client-facing portal)
 * - /dashboard, /clients, /api/*, /login, /auth/* → open (operator + internal)
 *
 * The middleware also refreshes expiring Supabase tokens on every request,
 * which is required for SSR auth to work correctly with @supabase/ssr.
 */

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const response = NextResponse.next({
    request: { headers: request.headers },
  })

  // All API routes, auth routes, and static assets pass through immediately
  const { pathname } = request.nextUrl
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/_next')
  ) {
    return response
  }

  // Create Supabase client for session refresh (standard @supabase/ssr pattern)
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          // Set on request for downstream server components
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          // Set on response to persist the refreshed token in the browser
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — getUser() is the only method that validates with Supabase servers
  const { data: { user } } = await supabase.auth.getUser()

  // Client portal — requires authentication
  if (pathname.startsWith('/portal')) {
    if (!user) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return response
  }

  // Operator routes (/dashboard, /clients, etc.) — open for now
  // THESIS NOTE: Operator auth will be added before any real client data is exposed.
  return response
}

export const config = {
  // Run on all routes except static files
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
