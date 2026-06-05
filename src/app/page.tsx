import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import LandingPage from './_components/LandingPage'

export const metadata = {
  title: 'Skapa — Built to create.',
  description:
    'AI-powered social media content agency. Posts, carousels, reels, and images — planned, created, and published for your brand automatically.',
  openGraph: {
    title: 'Skapa — Built to create.',
    description: 'Professional social media content management through AI-optimized pipelines.',
    type: 'website',
  },
}

/**
 * Resolve the correct dashboard URL for a logged-in user without redirecting them
 * away from the landing page. Clients go to /portal, operators go to /dashboard.
 */
async function resolveDashboardUrl(userId: string): Promise<string> {
  try {
    const user = await currentUser()
    const email = user?.emailAddresses[0]?.emailAddress
    if (!email) return '/dashboard'

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    const { data: client } = await supabase
      .from('clients')
      .select('id')
      .eq('email', email)
      .maybeSingle()

    return client ? '/portal' : '/dashboard'
  } catch {
    return '/dashboard'
  }
}

export default async function Page() {
  const { userId } = await auth()

  // Resolve dashboard URL for logged-in users without forcing a redirect.
  // The Nav will show "Open dashboard" instead of "Log in" when dashboardUrl is set.
  const dashboardUrl = userId ? await resolveDashboardUrl(userId) : null

  return <LandingPage dashboardUrl={dashboardUrl} />
}
