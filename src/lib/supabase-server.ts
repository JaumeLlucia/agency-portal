import { createClient } from '@supabase/supabase-js'

/**
 * Service-role Supabase client for server components and API routes.
 *
 * Uses createClient (not createServerClient from @supabase/ssr) so it never
 * picks up a Supabase Auth session from browser request cookies. With the app
 * using Clerk for auth, any lingering Supabase Auth session cookie would cause
 * createServerClient to use the `authenticated` role JWT instead of the
 * service_role key, silently bypassing the service role and hitting RLS deny
 * policies. createClient has no session handling — it always uses the key
 * passed to it, which is the service_role JWT.
 */
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}
