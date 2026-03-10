import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export default async function ClientPortalPage() {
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

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, tier')
    .eq('client_user_id', user!.id)
    .single()

  const { data: recentContent } = await supabase
    .from('content_items')
    .select('id, platform, content_type, status, caption, image_url, created_at')
    .eq('client_id', client!.id)
    .order('created_at', { ascending: false })
    .limit(6)

  const { count: publishedCount } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', client!.id)
    .eq('status', 'published')

  const { count: pendingCount } = await supabase
    .from('content_items')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', client!.id)
    .in('status', ['in_review', 'approved'])

  const section = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px' }}>

      <h1 style={{ fontSize: '24px', fontWeight: '400', marginBottom: '8px' }}>
        Welcome back
      </h1>
      <p style={{ color: '#555', fontSize: '14px', marginBottom: '40px' }}>
        {client?.tier?.charAt(0).toUpperCase()}{client?.tier?.slice(1)} plan
      </p>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '32px' }}>
        {[
          { label: 'Published', value: publishedCount || 0, color: '#8DB4A0' },
          { label: 'In progress', value: pendingCount || 0, color: '#C4956A' },
          { label: 'This month', value: recentContent?.length || 0, color: '#8AA8D4' },
        ].map(stat => (
          <div key={stat.label} style={{ ...section, marginBottom: 0, textAlign: 'center' as const }}>
            <div style={{ fontSize: '32px', fontWeight: '300', color: stat.color }}>{stat.value}</div>
            <div style={{ fontSize: '12px', color: '#555', marginTop: '4px' }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Recent content */}
      <div style={section}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '20px' }}>
          Recent content
        </div>
        {recentContent && recentContent.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
            {recentContent.map(item => (
              <div key={item.id} style={{ background: '#111', borderRadius: '8px', overflow: 'hidden', border: '1px solid #1e1e1e' }}>
                {item.image_url ? (
                  <img src={item.image_url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
                ) : (
                  <div style={{ width: '100%', aspectRatio: '1', background: '#1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: '11px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
                  </div>
                )}
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ fontSize: '11px', color: '#555', textTransform: 'capitalize', marginBottom: '4px' }}>
                    {item.platform} · {item.status.replace('_', ' ')}
                  </div>
                  <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }}>
                    {item.caption || 'No caption'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: '#444', fontSize: '14px' }}>No content yet — your first pieces are being created.</p>
        )}
      </div>

      {/* Message operator */}
      <div style={{ ...section, borderColor: '#2a2a2a' }}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>
          Send a note
        </div>
        <p style={{ fontSize: '13px', color: '#555', margin: '0 0 12px' }}>
          Need to flag something or share feedback? Send a note to your content manager.
        </p>
        <a href="mailto:hello@youragency.com" style={{
          display: 'inline-block', padding: '10px 20px',
          background: '#1a1a1a', border: '1px solid #2a2a2a',
          borderRadius: '8px', color: '#888', fontSize: '13px', textDecoration: 'none',
        }}>
          Contact us
        </a>
      </div>

    </div>
  )
}