import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

const STATUS_COLORS: Record<string, string> = {
  in_review: '#C4956A',
  approved: '#8DB4A0',
  client_review: '#8AA8D4',
  revision_requested: '#e87461',
  published: '#8DB4A0',
  rejected: '#555',
}

export default async function ClientContentPage() {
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
    .select('id')
    .eq('client_user_id', user!.id)
    .single()

  const { data: items } = await supabase
    .from('content_items')
    .select('id, platform, content_type, status, caption, image_url, hashtags, scheduled_at, published_at, created_at')
    .eq('client_id', client!.id)
    .order('created_at', { ascending: false })

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px' }}>
      <h1 style={{ fontSize: '22px', fontWeight: '400', marginBottom: '32px' }}>Content library</h1>

      {items && items.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {items.map(item => (
            <div key={item.id} style={{
              background: '#141414', border: '1px solid #1e1e1e', borderRadius: '12px',
              padding: '20px', display: 'grid', gridTemplateColumns: '80px 1fr auto', gap: '20px', alignItems: 'start',
            }}>
              {item.image_url ? (
                <img src={item.image_url} alt="" style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '6px' }} />
              ) : (
                <div style={{ width: '80px', height: '80px', background: '#1a1a1a', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: '10px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
                </div>
              )}
              <div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', color: '#666', textTransform: 'capitalize' }}>{item.platform}</span>
                  <span style={{ fontSize: '11px', color: '#444' }}>·</span>
                  <span style={{ fontSize: '11px', color: '#666', textTransform: 'capitalize' }}>{item.content_type}</span>
                </div>
                <p style={{ fontSize: '13px', color: '#888', margin: '0 0 8px', lineHeight: '1.5', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const }}>
                  {item.caption || 'No caption'}
                </p>
                {item.hashtags?.length > 0 && (
                  <div style={{ fontSize: '11px', color: '#444' }}>
                    {item.hashtags.slice(0, 5).map((h: string) => `#${h.replace(/^#/, '')}`).join(' ')}
                    {item.hashtags.length > 5 && ` +${item.hashtags.length - 5} more`}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right' as const }}>
                <span style={{
                  fontSize: '11px', padding: '3px 10px', borderRadius: '4px',
                  background: `${STATUS_COLORS[item.status] || '#555'}22`,
                  color: STATUS_COLORS[item.status] || '#555',
                  border: `1px solid ${STATUS_COLORS[item.status] || '#555'}44`,
                  whiteSpace: 'nowrap' as const,
                }}>
                  {item.status.replace('_', ' ')}
                </span>
                {item.published_at && (
                  <div style={{ fontSize: '11px', color: '#333', marginTop: '6px' }}>
                    {new Date(item.published_at).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ color: '#444', fontSize: '14px' }}>No content yet.</p>
      )}
    </div>
  )
}