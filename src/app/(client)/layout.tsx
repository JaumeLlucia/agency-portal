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
    .select('id, name')
    .eq('email', email!)
    .single()

  // If signed in but not a client, they're the operator — send to dashboard
  if (!client) redirect('/dashboard')

  return (
    <div style={{ minHeight: '100vh', background: '#0f0f0f', color: '#f0ede6', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{
        borderBottom: '1px solid #1e1e1e', padding: '16px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span style={{ fontSize: '15px', fontWeight: '600', color: '#f0ede6' }}>{client.name}</span>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <a href="/portal" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Overview</a>
          <a href="/portal/calendar" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Calendar</a>
          <a href="/portal/content" style={{ fontSize: '13px', color: '#666', textDecoration: 'none' }}>Content</a>
        </div>
      </div>
      {children}
    </div>
  )
}
