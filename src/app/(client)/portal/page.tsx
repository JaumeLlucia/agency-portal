'use client'

import { useState, useEffect } from 'react'

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#2D4530',
  tiktok:    '#5E4B3B',
  linkedin:  '#6B7B84',
  facebook:  '#6B7B84',
}

const STATUS_COLORS: Record<string, string> = {
  draft:              '#6B7B84',
  pending_generation: '#6B7B84',
  in_review:          '#5E4B3B',
  client_review:      '#2D4530',
  approved:           '#2D4530',
  revision_requested: '#9b3b2f',
  published:          '#2D4530',
}

const TUTORIAL_STEPS = [
  { icon: '📅', title: 'Content plan', body: 'Each month we prepare a plan of topics for your approval. You\'ll see them in the Calendar tab before anything is created.' },
  { icon: '✅', title: 'Review & approve', body: 'Once topics are approved, content (captions + images) is generated automatically. You can approve, revise, or discard each piece.' },
  { icon: '📝', title: 'Monthly brief', body: 'Use the brief section below to tell us about any upcoming campaigns, events, or special focus areas for next month.' },
  { icon: '🚀', title: 'Auto-publishing', body: 'Approved content publishes itself on schedule. You can always check what\'s live in the Content tab.' },
]

function getNextMonth() {
  const d = new Date()
  d.setMonth(d.getMonth() + 1)
  return d.toISOString().slice(0, 7)
}

export default function ClientPortalPage() {
  const [client, setClient] = useState<{
    id: string; name: string; tier: string;
    onboarding_status?: string; portal_tutorial_done?: boolean;
  } | null>(null)

  const [recentContent, setRecentContent]   = useState<any[]>([])
  const [awaitingReview, setAwaitingReview] = useState<any[]>([])
  const [publishedCount, setPublishedCount] = useState(0)
  const [pendingCount, setPendingCount]     = useState(0)
  const [draftCount, setDraftCount]         = useState(0)

  const [briefMonth]                  = useState(getNextMonth())
  const [briefText, setBriefText]     = useState('')
  const [briefSaving, setBriefSaving] = useState(false)
  const [briefSaved, setBriefSaved]   = useState(false)
  const [existingBrief, setExistingBrief] = useState('')

  const [tutorialStep, setTutorialStep]         = useState(0)
  const [tutorialVisible, setTutorialVisible]   = useState(false)
  const [dismissingTutorial, setDismissingTutorial] = useState(false)

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const [itemsRes, briefData] = await Promise.all([
      fetch('/api/portal/items').then(r => (r.ok ? r.json() : null)),
      fetch(`/api/portal/campaign-direction?month=${getNextMonth()}`).then(r => r.json()),
    ])

    if (!itemsRes?.client) return
    const c = itemsRes.client
    setClient(c)

    if (!c.portal_tutorial_done && c.onboarding_status && c.onboarding_status !== 'pending') {
      setTutorialVisible(true)
    }

    const items: any[] = itemsRes.items || []
    setRecentContent(items.slice(0, 6))
    setPublishedCount(items.filter((i: any) => i.status === 'published').length)
    setPendingCount(items.filter((i: any) => ['in_review', 'client_review', 'approved'].includes(i.status)).length)
    setDraftCount(items.filter((i: any) => i.status === 'draft').length)
    setAwaitingReview(items.filter((i: any) => i.status === 'client_review').slice(0, 3))

    if (briefData?.campaign_direction) {
      setExistingBrief(briefData.campaign_direction)
      setBriefText(briefData.campaign_direction)
    }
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

  async function dismissTutorial() {
    setDismissingTutorial(true)
    await fetch('/api/portal/tutorial-done', { method: 'POST' })
    setTutorialVisible(false)
    setDismissingTutorial(false)
    setClient(c => c ? { ...c, portal_tutorial_done: true } : c)
  }

  const section: React.CSSProperties = {
    background: '#fff', border: '1px solid var(--skapa-border)',
    borderRadius: 'var(--r-md)', padding: 24, marginBottom: 16,
  }
  const kicker: React.CSSProperties = {
    fontSize: 11, letterSpacing: '0.16em', color: 'var(--skapa-slate)', textTransform: 'uppercase', fontWeight: 500,
  }
  const display = 'var(--font-display)'

  const nextMonthName = new Date(briefMonth + '-01').toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const isNewClient = !client?.onboarding_status || client.onboarding_status === 'pending'
  const profileSubmitted = client?.onboarding_status === 'profile_submitted'

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '48px clamp(20px,4vw,24px)' }}>

      <h1 style={{ fontFamily: display, fontWeight: 300, fontSize: 'clamp(30px,4vw,46px)', color: 'var(--skapa-forest)', letterSpacing: '-0.02em', marginBottom: 6 }}>
        Welcome back{client?.name ? `, ${client.name}` : ''}
      </h1>
      <p style={{ color: 'var(--skapa-slate)', fontSize: 14, marginBottom: 36, textTransform: 'capitalize' }}>
        {client?.tier} plan
      </p>

      {/* New client onboarding banner */}
      {isNewClient && (
        <div style={{ ...section, background: 'rgba(45,69,48,0.05)', borderColor: 'var(--skapa-forest)', padding: '28px 24px' }}>
          <div style={{ fontSize: 14, color: 'var(--skapa-forest)', fontWeight: 600, marginBottom: 8 }}>
            Welcome to Skapa — your portal is ready.
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--skapa-bark)', lineHeight: 1.65, margin: '0 0 16px', maxWidth: 560 }}>
            Your content manager has been notified and will reach out soon. You can also fill in a quick
            brand profile yourself to help us get started faster.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <a href="/portal/onboarding" style={{ padding: '10px 18px', background: 'var(--skapa-forest)', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 13, textDecoration: 'none', fontWeight: 500 }}>
              Set up brand profile →
            </a>
            <span style={{ fontSize: 12.5, color: 'var(--skapa-slate)' }}>or wait — we&apos;ll contact you shortly</span>
          </div>
        </div>
      )}

      {/* Profile submitted confirmation */}
      {profileSubmitted && (
        <div style={{ ...section, background: 'var(--skapa-linen)', borderColor: 'var(--skapa-border)' }}>
          <div style={{ fontSize: 13.5, color: 'var(--skapa-forest)', fontWeight: 600, marginBottom: 4 }}>Brand profile received</div>
          <div style={{ fontSize: 12.5, color: 'var(--skapa-bark)' }}>
            Your content manager is reviewing it and will get in touch to finalise everything before your first content plan.
          </div>
        </div>
      )}

      {/* In-portal tutorial */}
      {tutorialVisible && (
        <div style={{ ...section, background: 'var(--skapa-linen)', borderColor: 'var(--skapa-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
            <div style={kicker}>Quick tour — {tutorialStep + 1} of {TUTORIAL_STEPS.length}</div>
            <button onClick={dismissTutorial} disabled={dismissingTutorial} style={{ background: 'transparent', border: 'none', color: 'var(--skapa-slate)', fontSize: 13, cursor: 'pointer' }}>Got it ✓</button>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            <div style={{ fontSize: 28, flexShrink: 0 }}>{TUTORIAL_STEPS[tutorialStep].icon}</div>
            <div>
              <div style={{ fontFamily: display, fontSize: 22, color: 'var(--skapa-forest)', marginBottom: 4 }}>{TUTORIAL_STEPS[tutorialStep].title}</div>
              <div style={{ fontSize: 13.5, color: 'var(--skapa-bark)', lineHeight: 1.65 }}>{TUTORIAL_STEPS[tutorialStep].body}</div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20, alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {TUTORIAL_STEPS.map((_, i) => (
                <div key={i} onClick={() => setTutorialStep(i)} style={{ width: 7, height: 7, borderRadius: '50%', background: i === tutorialStep ? 'var(--skapa-forest)' : 'var(--skapa-border)', cursor: 'pointer' }} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {tutorialStep > 0 && (
                <button onClick={() => setTutorialStep(t => t - 1)} style={{ padding: '6px 12px', background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: 8, color: 'var(--skapa-bark)', fontSize: 12, cursor: 'pointer' }}>←</button>
              )}
              {tutorialStep < TUTORIAL_STEPS.length - 1 ? (
                <button onClick={() => setTutorialStep(t => t + 1)} style={{ padding: '6px 16px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 8, color: 'var(--skapa-bg)', fontSize: 12, cursor: 'pointer' }}>Next →</button>
              ) : (
                <button onClick={dismissTutorial} disabled={dismissingTutorial} style={{ padding: '6px 16px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 8, color: 'var(--skapa-bg)', fontSize: 12, cursor: 'pointer' }}>Done ✓</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Action alerts */}
      {awaitingReview.length > 0 && (
        <div style={{ ...section, borderColor: 'var(--skapa-forest)', borderLeftWidth: 3 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13.5, color: 'var(--skapa-forest)', fontWeight: 600, marginBottom: 4 }}>
                {awaitingReview.length} piece{awaitingReview.length > 1 ? 's' : ''} awaiting your approval
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--skapa-slate)' }}>Review the generated content before it goes live.</div>
            </div>
            <a href="/portal/content" style={{ padding: '9px 18px', background: 'var(--skapa-forest)', borderRadius: 100, color: 'var(--skapa-bg)', fontSize: 12.5, textDecoration: 'none', fontWeight: 500 }}>Review now →</a>
          </div>
        </div>
      )}

      {draftCount > 0 && (
        <div style={{ ...section, borderColor: 'var(--skapa-bark)', borderLeftWidth: 3 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13.5, color: 'var(--skapa-bark)', fontWeight: 600, marginBottom: 4 }}>
                {draftCount} content topic{draftCount > 1 ? 's' : ''} ready for your pre-approval
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--skapa-slate)' }}>Review the monthly plan and approve the topics you want produced.</div>
            </div>
            <a href="/portal/calendar" style={{ padding: '9px 18px', background: '#fff', border: '1px solid var(--skapa-bark)', borderRadius: 100, color: 'var(--skapa-bark)', fontSize: 12.5, textDecoration: 'none', fontWeight: 500 }}>Review plan →</a>
          </div>
        </div>
      )}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 }}>
        {[
          { label: 'Published', value: publishedCount },
          { label: 'In progress', value: pendingCount },
          { label: 'Awaiting review', value: awaitingReview.length },
        ].map(stat => (
          <div key={stat.label} style={{ ...section, marginBottom: 0, textAlign: 'center' }}>
            <div style={{ fontFamily: display, fontSize: 44, fontWeight: 300, color: 'var(--skapa-forest)', lineHeight: 1 }}>{stat.value}</div>
            <div style={{ fontSize: 12, color: 'var(--skapa-slate)', marginTop: 6 }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Monthly brief */}
      <div style={section}>
        <div style={{ ...kicker, marginBottom: 4 }}>{nextMonthName} notes</div>
        <p style={{ fontSize: 13.5, color: 'var(--skapa-bark)', margin: '0 0 16px', lineHeight: 1.6 }}>
          Tell us about anything special for next month — a campaign, product launch, seasonal focus, or event.
          We read these before building your content plan. The more specific, the better.
        </p>
        <textarea
          value={briefText}
          onChange={e => setBriefText(e.target.value)}
          placeholder={`e.g. "April is our summer launch — focus on the new outdoor menu and the terrace reopening. Build excitement for the event on the 15th."`}
          style={{
            width: '100%', minHeight: 100, background: 'var(--skapa-bg)',
            border: '1px solid var(--skapa-border)', borderRadius: 10,
            color: 'var(--skapa-fg)', fontSize: 13.5, padding: 12,
            resize: 'vertical', lineHeight: 1.6, boxSizing: 'border-box', fontFamily: 'var(--font-body)',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <span style={{ fontSize: 12, color: 'var(--skapa-slate)' }}>{existingBrief && briefText === existingBrief ? '✓ Saved' : ''}</span>
          <button onClick={saveBrief} disabled={briefSaving || !briefText.trim() || briefText === existingBrief}
            style={{
              padding: '9px 22px', background: 'var(--skapa-forest)', border: 'none', borderRadius: 100,
              color: 'var(--skapa-bg)', fontSize: 13, cursor: 'pointer', fontWeight: 500,
              opacity: briefSaving || !briefText.trim() || briefText === existingBrief ? 0.45 : 1,
            }}>
            {briefSaving ? 'Saving…' : briefSaved ? 'Saved ✓' : 'Save notes'}
          </button>
        </div>
      </div>

      {/* Recent content */}
      <div style={section}>
        <div style={{ ...kicker, marginBottom: 20 }}>Recent content</div>
        {recentContent.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
            {recentContent.map((item: any) => (
              <div key={item.id} style={{ background: 'var(--skapa-bg)', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--skapa-border)' }}>
                {item.image_url ? (
                  <img src={item.image_url} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
                ) : (
                  <div style={{ width: '100%', aspectRatio: '1', background: 'var(--skapa-linen)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: 11, color: 'var(--skapa-slate)', textTransform: 'capitalize' }}>{item.content_type}</span>
                  </div>
                )}
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 10, color: PLATFORM_COLORS[item.platform] || 'var(--skapa-slate)', textTransform: 'capitalize', fontWeight: 500 }}>{item.platform}</span>
                    <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 4, background: `${STATUS_COLORS[item.status] || '#6B7B84'}1A`, color: STATUS_COLORS[item.status] || 'var(--skapa-slate)' }}>
                      {item.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--skapa-bark)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                    {item.caption || 'No caption yet'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: 'var(--skapa-slate)', fontSize: 14 }}>
            {isNewClient ? 'Your first pieces are on their way — we\'ll notify you when content is ready to review.' : 'No content yet — your first pieces are being created.'}
          </p>
        )}
      </div>

      {/* Contact */}
      <div style={section}>
        <div style={{ ...kicker, marginBottom: 12 }}>Send a note</div>
        <p style={{ fontSize: 13.5, color: 'var(--skapa-bark)', margin: '0 0 14px' }}>
          Need to flag something or share feedback? Get in touch with your content manager.
        </p>
        <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'}`} style={{
          display: 'inline-block', padding: '11px 22px', background: '#fff',
          border: '1px solid var(--skapa-forest)', borderRadius: 100, color: 'var(--skapa-forest)', fontSize: 13, textDecoration: 'none', fontWeight: 500,
        }}>Contact us</a>
      </div>

    </div>
  )
}
