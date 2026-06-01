import { auth, currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'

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

  const isNew       = !client.onboarding_status || client.onboarding_status === 'pending'
  const showTutorial = !client.portal_tutorial_done && !isNew

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>
      {/* Nav */}
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '16px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: '#0f0f0f',
      }}>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <span style={{ fontFamily: 'Georgia, serif', fontSize: '17px', color: '#C05535', letterSpacing: '-0.3px', marginRight: '8px' }}>
            Skapa
          </span>
          <a href="/portal"          style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Overview</a>
          <a href="/portal/calendar" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Calendar</a>
          <a href="/portal/content"  style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Content</a>
        </div>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          {isNew && (
            <a href="/portal/onboarding" style={{
              fontSize: '12px', padding: '5px 12px',
              background: '#C0553520', border: '1px solid #C0553540',
              borderRadius: '6px', color: '#C05535', textDecoration: 'none',
            }}>
              Set up brand →
            </a>
          )}
          <span style={{ fontSize: '13px', color: '#555' }}>{client.name}</span>
        </div>
      </div>

      {/* Tutorial banner — shown once after first login if not new */}
      {showTutorial && (
        <TutorialBanner />
      )}

      {children}
    </div>
  )
}

// Simple inline client component for the dismissible tutorial banner
function TutorialBanner() {
  return (
    <TutorialBannerClient />
  )
}

// This must be in a separate file to use 'use client'; for now we inline a
// server-rendered static banner and let the client portal page handle the
// interactive tutorial hints.  The layout stays a pure server component.
function TutorialBannerClient() {
  return (
    <div style={{
      background: '#0d1a26', borderBottom: '1px solid #1a3a5a',
      padding: '12px 32px',
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    }}>
      <div style={{ fontSize: '13px', color: '#8AA8D4' }}>
        <span style={{ fontWeight: '500', marginRight: '8px' }}>Welcome to your portal.</span>
        Review your content plan, approve topics, and add notes for next month.
      </div>
      <a href="/portal/onboarding" style={{
        fontSize: '12px', color: '#8AA8D4', textDecoration: 'none',
        padding: '5px 12px', border: '1px solid #2a4a6a', borderRadius: '6px',
      }}>
        Set up brand profile →
      </a>
    </div>
  )
}
