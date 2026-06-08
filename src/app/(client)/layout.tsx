import { auth, currentUser } from '@clerk/nextjs/server'
import { UserButton } from '@clerk/nextjs'
import { createClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import Wordmark from '../_components/brand/Wordmark'
import PortalNav from './PortalNav'

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect('/login')

  const user = await currentUser()
  const email = user?.emailAddresses[0]?.emailAddress

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, tier, onboarding_status, portal_tutorial_done, subscription_status')
    .eq('email', email!)
    .single()

  // Signed in but not a client → operator, send to dashboard
  if (!client) redirect('/dashboard')

  const isNew = !client.onboarding_status || client.onboarding_status === 'pending'

  return (
    <div style={{ minHeight: '100vh', background: 'var(--skapa-bg)', color: 'var(--skapa-fg)', fontFamily: 'var(--font-body)' }}>
      {/* Nav */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        borderBottom: '1px solid var(--skapa-border)',
        padding: '0 clamp(20px,4vw,40px)', height: 64,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: 'rgba(245,242,235,0.85)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
      }}>
        <div style={{ display: 'flex', gap: 'clamp(16px,3vw,30px)', alignItems: 'center' }}>
          <a href="/portal" style={{ textDecoration: 'none', marginRight: 4 }}><Wordmark size={23} /></a>
          <PortalNav />
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {isNew && (
            <a href="/portal/onboarding" style={{
              fontSize: 12.5, padding: '7px 14px', background: 'var(--skapa-forest)',
              borderRadius: 100, color: 'var(--skapa-bg)', textDecoration: 'none', fontWeight: 500,
            }}>Set up brand →</a>
          )}
          <span style={{ fontSize: 13, color: 'var(--skapa-slate)' }}>{client.name}</span>
          <UserButton />
        </div>
      </header>

      {children}
    </div>
  )
}
