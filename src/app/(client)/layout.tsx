import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cs) => cs.forEach(({ name, value, options }) =>
          cookieStore.set(name, value, options)
        ),
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Verify this user is a client, not an agency operator
  const { data: client } = await supabase
    .from('clients')
    .select('id, name')
    .eq('client_user_id', user.id)
    .single()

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