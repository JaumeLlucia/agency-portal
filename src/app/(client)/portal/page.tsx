'use client'

import { useState, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#C4956A',
  tiktok:    '#8AA8D4',
  linkedin:  '#8DB4A0',
  facebook:  '#7B9CC2',
}

const STATUS_COLORS: Record<string, string> = {
  draft:             '#444',
  pending_generation:'#6B8A7A',
  in_review:         '#C4956A',
  client_review:     '#8AA8D4',
  approved:          '#8DB4A0',
  revision_requested:'#e87461',
  published:         '#8DB4A0',
}

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7)
}

function getNextMonth() {
  const d = new Date()
  d.setMonth(d.getMonth() + 1)
  return d.toISOString().slice(0, 7)
}

export default function ClientPortalPage() {
  const [client, setClient] = useState<{ id: string; name: string; tier: string } | null>(null)
  const [recentContent, setRecentContent] = useState<any[]>([])
  const [awaitingReview, setAwaitingReview] = useState<any[]>([])
  const [publishedCount, setPublishedCount] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [calendarStatus, setCalendarStatus] = useState<'draft' | 'pending_review' | 'approved' | null>(null)
  const [draftCount, setDraftCount] = useState(0)

  // Monthly brief state
  const [briefMonth, setBriefMonth] = useState(getNextMonth())
  const [briefText, setBriefText] = useState('')
  const [briefSaving, setBriefSaving] = useState(false)
  const [briefSaved, setBriefSaved] = useState(false)
  const [existingBrief, setExistingBrief] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: clientData } = await supabase
      .from('clients')
      .select('id, name, tier')
      .eq('client_user_id', user.id)
      .single()

    if (!clientData) return
    setClient(clientData)

    // Load stats + content
    const [items, published, pending, calItems, briefData] = await Promise.all([
      supabase.from('content_items')
        .select('id, platform, content_type, status, caption, image_url, created_at')
        .eq('client_id', clientData.id)
        .order('created_at', { ascending: false })
        .limit(6),
      supabase.from('content_items')
        .select('*', { count: 'exact', head: true })
        .eq('client_id', clientData.id)
        .eq('status', 'published'),
      supabase.from('content_items')
        .select('*', { count: 'exact', head: true })
        .eq('client_id', clientData.id)
        .in('status', ['in_review', 'client_review', 'approved']),
      // Count draft topic cards awaiting pre-approval
      supabase.from('content_items')
        .select('id, status', { count: 'exact' })
        .eq('client_id', clientData.id)
        .eq('status', 'draft'),
      // Fetch existing brief for next month
      fetch(`/api/portal/campaign-direction?month=${getNextMonth()}`).then(r => r.json()),
    ])

    setRecentContent(items.data || [])
    setPublishedCount(published.count || 0)
    setPendingCount(pending.count || 0)
    setDraftCount(calItems.count || 0)
    if (briefData?.campaign_direction) {
      setExistingBrief(briefData.campaign_direction)
      setBriefText(briefData.campaign_direction)
    }
    if (briefData?.calendar_status) {
      setCalendarStatus(briefData.calendar_status)
    }

    // Items awaiting client review
    const { data: reviewItems } = await supabase
      .from('content_items')
      .select('id, platform, content_type, status, caption, image_url, scheduled_at')
      .eq('client_id', clientData.id)
      .eq('status', 'client_review')
      .order('scheduled_at', { ascending: true })
      .limit(3)

    setAwaitingReview(reviewItems || [])
  }

  async function saveBrief() {
    if (!briefText.trim()) return
    setBriefSaving(true)
    try {
      await fetch('/api/portal/campaign-direction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: briefMonth, direction: briefText }),
      })
      setExistingBrief(briefText)
      setBriefSaved(true)
      setTimeout(() => setBriefSaved(false), 2500)
    } finally {
      setBriefSaving(false)
    }
  }

  const section = {
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  const nextMonthName = new Date(briefMonth + '-01').toLocaleString('en-US', { month: 'long', year: 'numeric' })

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px' }}>

      <h1 style={{ fontSize: '24px', fontWeight: '400', marginBottom: '8px' }}>
        Welcome back{client?.name ? `, ${client.name}` : ''}
      </h1>
      <p style={{ color: '#555', fontSize: '14px', marginBottom: '40px', textTransform: 'capitalize' }}>
        {client?.tier} plan
      </p>

      {/* Action alerts */}
      {awaitingReview.length > 0 && (
        <div style={{ ...section, borderColor: '#8AA8D480', background: '#0f1a22', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '13px', color: '#8AA8D4', fontWeight: '500', marginBottom: '4px' }}>
                {awaitingReview.length} piece{awaitingReview.length > 1 ? 's' : ''} awaiting your approval
              </div>
              <div style={{ fontSize: '12px', color: '#555' }}>
                Review the generated content before it goes live.
              </div>
            </div>
            <a href="/portal/content" style={{
              padding: '8px 16px', background: '#1a2a38', border: '1px solid #8AA8D444',
              borderRadius: '8px', color: '#8AA8D4', fontSize: '12px', textDecoration: 'none',
            }}>
              Review now →
            </a>
          </div>
        </div>
      )}

      {draftCount > 0 && (
        <div style={{ ...section, borderColor: '#C4956A80', background: '#1a140e', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '13px', color: '#C4956A', fontWeight: '500', marginBottom: '4px' }}>
                {draftCount} content topic{draftCount > 1 ? 's' : ''} ready for your pre-approval
              </div>
              <div style={{ fontSize: '12px', color: '#555' }}>
                Review the monthly plan and approve the topics you want produced.
              </div>
            </div>
            <a href="/portal/calendar" style={{
              padding: '8px 16px', background: '#201408', border: '1px solid #C4956A44',
              borderRadius: '8px', color: '#C4956A', fontSize: '12px', textDecoration: 'none',
            }}>
              Review plan →
            </a>
          </div>
        </div>
      )}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '16px' }}>
        {[
          { label: 'Published', value: publishedCount, color: '#8DB4A0' },
          { label: 'In progress', value: pendingCount, color: '#C4956A' },
          { label: 'Awaiting review', value: awaitingReview.length, color: '#8AA8D4' },
        ].map(stat => (
          <div key={stat.label} style={{ ...section, marginBottom: 0, textAlign: 'center' as const }}>
            <div style={{ fontSize: '32px', fontWeight: '300', color: stat.color }}>{stat.value}</div>
            <div style={{ fontSize: '12px', color: '#555', marginTop: '4px' }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Monthly brief */}
      <div style={section}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '4px' }}>
          {nextMonthName} brief
        </div>
        <p style={{ fontSize: '13px', color: '#444', margin: '0 0 16px', lineHeight: '1.6' }}>
          Tell us about any special focus for next month — a campaign, seasonal promotion, product launch, or anything you want highlighted. This shapes the content plan we create for you.
        </p>
        <textarea
          value={briefText}
          onChange={e => setBriefText(e.target.value)}
          placeholder={`e.g. "April is our summer launch — focus on our new outdoor menu and the terrace reopening. We want to build excitement around the event on the 15th."`}
          style={{
            width: '100%', minHeight: '100px', background: '#111',
            border: '1px solid #2a2a2a', borderRadius: '8px',
            color: '#e0ddd8', fontSize: '13px', padding: '12px',
            resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
          <span style={{ fontSize: '12px', color: '#333' }}>
            {existingBrief && briefText === existingBrief ? '✓ Brief saved' : ''}
          </span>
          <button
            onClick={saveBrief}
            disabled={briefSaving || !briefText.trim() || briefText === existingBrief}
            style={{
              padding: '8px 20px',
              background: briefSaved ? '#1a2e20' : '#1a1a1a',
              border: `1px solid ${briefSaved ? '#8DB4A044' : '#2a2a2a'}`,
              borderRadius: '8px',
              color: briefSaved ? '#8DB4A0' : '#888',
              fontSize: '13px', cursor: 'pointer',
              opacity: briefSaving || !briefText.trim() || briefText === existingBrief ? 0.5 : 1,
            }}
          >
            {briefSaving ? 'Saving…' : briefSaved ? 'Saved ✓' : 'Save brief'}
          </button>
        </div>
      </div>

      {/* Recent content */}
      <div style={section}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '20px' }}>
          Recent content
        </div>
        {recentContent.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
            {recentContent.map((item: any) => (
              <div key={item.id} style={{ background: '#111', borderRadius: '8px', overflow: 'hidden', border: '1px solid #1e1e1e' }}>
                {item.image_url ? (
                  <img src={item.image_url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
                ) : (
                  <div style={{ width: '100%', aspectRatio: '1', background: '#1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: '11px', color: '#333', textTransform: 'capitalize' }}>{item.content_type}</span>
                  </div>
                )}
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '10px', color: PLATFORM_COLORS[item.platform] || '#555', textTransform: 'capitalize' }}>
                      {item.platform}
                    </span>
                    <span style={{
                      fontSize: '10px', padding: '1px 6px', borderRadius: '3px',
                      background: `${STATUS_COLORS[item.status] || '#555'}22`,
                      color: STATUS_COLORS[item.status] || '#555',
                    }}>
                      {item.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }}>
                    {item.caption || 'No caption yet'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: '#444', fontSize: '14px' }}>No content yet — your first pieces are being created.</p>
        )}
      </div>

      {/* Contact */}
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
