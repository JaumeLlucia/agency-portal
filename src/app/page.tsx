import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { Fraunces, Bricolage_Grotesque } from 'next/font/google'
import LandingPage from './_components/LandingPage'

// Fonts scoped to the landing page only — not loaded app-wide
// Fraunces is a variable font — axes (SOFT, WONK) require weight: 'variable', not a discrete array
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  weight: 'variable',
  axes: ['SOFT', 'WONK'],
})
// Bricolage Grotesque is also variable — load as variable weight
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
  weight: 'variable',
})

export const metadata = {
  title: 'Skapa — Your brand, published daily',
  description:
    'AI-powered social media content agency. Posts, carousels, reels, and images — planned, created, and published for your brand automatically.',
  openGraph: {
    title: 'Skapa — Your brand, published daily',
    description: 'AI-powered social media content agency for small and medium businesses.',
    type: 'website',
  },
}

export default async function Page() {
  const { userId } = await auth()

  if (userId) {
    const user = await currentUser()
    const email = user?.emailAddresses[0]?.emailAddress
    if (email) {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )
      const { data: client } = await supabase
        .from('clients').select('id').eq('email', email).single()
      if (client) redirect('/portal')
    }
    redirect('/dashboard')
  }

  return (
    <div className={`${fraunces.variable} ${bricolage.variable}`}>
      <LandingPage />
    </div>
  )
}
