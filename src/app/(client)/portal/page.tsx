'use client'

import { useState, useEffect } from 'react'

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#C4956A',
  tiktok:    '#8AA8D4',
  linkedin:  '#8DB4A0',
  facebook:  '#7B9CC2',
}

const STATUS_COLORS: Record<string, string> = {
  draft:              '#444',
  pending_generation: '#6B8A7A',
  in_review:          '#C4956A',
  client_review:      '#8AA8D4',
  approved:           '#8DB4A0',
  revision_requested: '#e87461',
  published:          '#8DB4A0',
}

// Tutorial steps shown in-portal for first-time users
const TUTORIAL_STEPS = [
  { icon: '📅', title: 'Content plan', body: 'Each month we prepare a plan of topics for your approval. You\'ll see them in the Calendar tab before anything is created.' },
  { icon: '✅', title: 'Review & approve', body: 'Once topics are approved, content (captions + images) is generated automatically. You can approve, revise, or discard each piece.' },
  { icon: '📝', title: 'Monthly brief', body: 'Use the brief section below to tell us about any upcoming campaigns, events, or special focus areas for next month.' },
  { icon: '🚀', title: 'Auto-publishing', body: 'Approved content publishes itself on schedule. You can always check what\'s live in the Content tab.' },
]

function getCurrentMonth() {
  return new Date().toISOString().slice(0, 7)
}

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

  const [briefMonth, setBriefMonth]   = useState(getNextMonth())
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

    // Show tutorial for first-time users who have completed onboarding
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
    background: '#141414', border: '1px solid #1e1e1e',
    borderRadius: '12px', padding: '24px', marginBottom: '16px',
  }

  const nextMonthName = new Date(briefMonth + '-01').toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const isNewClient = !client?.onboarding_status || client.onboarding_status === 'pending'
  const profileSubmitted = client?.onboarding_status === 'profile_submitted'

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 24px' }}>

      <h1 style={{ fontSize: '24px', fontWeight: '400', marginBottom: '8px' }}>
        Welcome back{client?.name ? `, ${client.name}` : ''}
      </h1>
      <p style={{ color: '#555', fontSize: '14px', marginBottom: '32px', textTransform: 'capitalize' }}>
        {client?.tier} plan
      </p>

      {/* ── New client onboarding banner ──────────────────────────────────── */}
      {isNewClient && (
        <div style={{
          ...section,
          background: '#0d1a0d', borderColor: '#1a4a1a',
          marginBottom: '20px', padding: '28px 24px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '24px', flexWrap: 'wrap' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '14px', color: '#8DB4A0', fontWeight: '500', marginBottom: '8px' }}>
                Welcome to Skapa — your portal is ready.
              </div>
              <p style={{ fontSize: '13px', color: '#556655', lineHeight: '1.65', margin: '0 0 16px' }}>
                Your content manager has been notified and will reach out soon to start your onboarding.
                You can also fill in a quick brand profile yourself to help us get started faster.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <a href="/portal/onboarding" style={{
                  padding: '9px 18px', background: '#1a3a1a',
                  border: '1px solid #2a5a2a', borderRadius: '8px',
                  color: '#8DB4A0', fontSize: '13px', textDecoration: 'none',
                }}>
                  Set up brand profile →
                </a>
                <span style={{ fontSize: '12px', color: '#445544', alignSelf: 'center' }}>
                  or wait — we&apos;ll contact you shortly
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Profile submitted confirmation ────────────────────────────────── */}
      {profileSubmitted && (
        <div style={{
          ...section,
          background: '#0f1a26', borderColor: '#1a3a5a',
          marginBottom: '20px',
        }}>
          <div style={{ fontSize: '13px', color: '#8AA8D4', fontWeight: '500', marginBottom: '4px' }}>
            Brand profile received
          </div>
          <div style={{ fontSize: '12px', color: '#445566' }}>
            Your content manager is reviewing it and will get in touch to finalize everything before your first content plan.
          </div>
        </div>
      )}

      {/* ── In-portal tutorial ────────────────────────────────────────────── */}
      {tutorialVisible && (
        <div style={{
          ...section,
          background: '#14140a', borderColor: '#3a3a18',
          marginBottom: '20px', padding: '24px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#8A8050', textTransform: 'uppercase' }}>
              Quick tour — {tutorialStep + 1} of {TUTORIAL_STEPS.length}
            </div>
            <button onClick={dismissTutorial} disabled={dismissingTutorial} style={{
              background: 'transparent', border: 'none', color: '#555', fontSize: '13px',
              cursor: 'pointer', padding: '0',
            }}>
              Got it ✓
            </button>
          </div>

          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ fontSize: '28px', flexShrink: 0 }}>{TUTORIAL_STEPS[tutorialStep].icon}</div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '500', color: '#C4B870', marginBottom: '6px' }}>
                {TUTORIAL_STEPS[tutorialStep].title}
              </div>
              <div style={{ fontSize: '13px', color: '#888060', lineHeight: '1.65' }}>
                {TUTORIAL_STEPS[tutorialStep].body}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '20px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {TUTORIAL_STEPS.map((_, i) => (
                <div key={i} style={{
                  width: '6px', height: '6px', borderRadius: '50%',
                  background: i === tutorialStep ? '#C4B870' : '#3a3a18',
                  cursor: 'pointer',
                }} onClick={() => setTutorialStep(i)} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {tutorialStep > 0 && (
                <button onClick={() => setTutorialStep(t => t - 1)} style={{
                  padding: '6px 12px', background: 'transparent', border: '1px solid #3a3a18',
                  borderRadius: '6px', color: '#666', fontSize: '12px', cursor: 'pointer',
                }}>←</button>
              )}
              {tutorialStep < TUTORIAL_STEPS.length - 1 ? (
                <button onClick={() => setTutorialStep(t => t + 1)} style={{
                  padding: '6px 14px', background: '#2a2a0a', border: '1px solid #4a4a20',
                  borderRadius: '6px', color: '#C4B870', fontSize: '12px', cursor: 'pointer',
                }}>Next →</button>
              ) : (
                <button onClick={dismissTutorial} disabled={dismissingTutorial} style={{
                  padding: '6px 14px', background: '#2a2a0a', border: '1px solid #4a4a20',
                  borderRadius: '6px', color: '#C4B870', fontSize: '12px', cursor: 'pointer',
                }}>Done ✓</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Action alerts ─────────────────────────────────────────────────── */}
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

      {/* ── Stats ─────────────────────────────────────────────────────────── */}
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

      {/* ── Monthly brief ─────────────────────────────────────────────────── */}
      <div style={section}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '4px' }}>
          {nextMonthName} notes
        </div>
        <p style={{ fontSize: '13px', color: '#444', margin: '0 0 16px', lineHeight: '1.6' }}>
          Tell us about anything special for next month — a campaign, product launch, seasonal focus,
          or event. We read these before building your content plan. The more specific, the better.
        </p>
        <textarea
          value={briefText}
          onChange={e => setBriefText(e.target.value)}
          placeholder={`e.g. "April is our summer launch — focus on the new outdoor menu and the terrace reopening. We want to build excitement around the event on the 15th."`}
          style={{
            width: '100%', minHeight: '100px', background: '#111',
            border: '1px solid #2a2a2a', borderRadius: '8px',
            color: '#e0ddd8', fontSize: '13px', padding: '12px',
            resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
          <span style={{ fontSize: '12px', color: '#333' }}>
            {existingBrief && briefText === existingBrief ? '✓ Saved' : ''}
          </span>
          <button
            onClick={saveBrief}
            disabled={briefSaving || !briefText.trim() || briefText === existingBrief}
            style={{
              padding: '8px 20px',
              background: briefSaved ? '#1a2e20' : '#1a1a1a',
              border: `1px solid ${briefSaved ? '#8DB4A044' : '#2a2a2a'}`,
              borderRadius: '8px', color: briefSaved ? '#8DB4A0' : '#888',
              fontSize: '13px', cursor: 'pointer',
              opacity: briefSaving || !briefText.trim() || briefText === existingBrief ? 0.5 : 1,
            }}
          >
            {briefSaving ? 'Saving…' : briefSaved ? 'Saved ✓' : 'Save notes'}
          </button>
        </div>
      </div>

      {/* ── Recent content ────────────────────────────────────────────────── */}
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
          <p style={{ color: '#444', fontSize: '14px' }}>
            {isNewClient
              ? 'Your first pieces are on their way — we\'ll notify you when content is ready to review.'
              : 'No content yet — your first pieces are being created.'}
          </p>
        )}
      </div>

      {/* ── Contact ───────────────────────────────────────────────────────── */}
      <div style={{ ...section, borderColor: '#2a2a2a' }}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#555', textTransform: 'uppercase', marginBottom: '12px' }}>
          Send a note
        </div>
        <p style={{ fontSize: '13px', color: '#555', margin: '0 0 12px' }}>
          Need to flag something or share feedback? Get in touch with your content manager.
        </p>
        <a href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'hello@skapa.agency'}`} style={{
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
