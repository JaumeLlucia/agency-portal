// Printable ROI report for a client.
// Operator-facing — accessible at /clients/[id]/report.
// Print with Ctrl+P / Cmd+P; the @media print styles hide all navigation.

import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase-server'
import Link from 'next/link'

const TRADITIONAL_COST_PER_POST = 200
const AI_COST_PER_POST = 0.5

async function getReportData(clientId: string) {
  const supabase = createServiceClient()

  const [clientRes, itemsRes, brandRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, tier, plan, status, created_at')
      .eq('id', clientId)
      .single(),
    supabase
      .from('content_items')
      .select('platform, content_type, status, likes, reach, engagement_rate, published_at, created_at')
      .eq('client_id', clientId),
    supabase
      .from('brand_profiles')
      .select('tagline, last_learning_extraction')
      .eq('client_id', clientId)
      .single(),
  ])

  if (!clientRes.data) return null

  const items = itemsRes.data || []
  const published = items.filter(i => i.status === 'published')
  const approved = items.filter(i => i.status === 'approved' || i.status === 'published')

  const byPlatform: Record<string, number> = {}
  const byType: Record<string, number> = {}
  for (const item of published) {
    byPlatform[item.platform] = (byPlatform[item.platform] || 0) + 1
    byType[item.content_type] = (byType[item.content_type] || 0) + 1
  }

  const withEngagement = published.filter(i => i.engagement_rate != null && i.engagement_rate > 0)
  const avgEngagement = withEngagement.length > 0
    ? withEngagement.reduce((s, i) => s + (i.engagement_rate || 0), 0) / withEngagement.length
    : null
  const totalLikes = published.reduce((s, i) => s + (i.likes || 0), 0)
  const totalReach = published.reduce((s, i) => s + (i.reach || 0), 0)

  const n = published.length
  return {
    client: clientRes.data,
    tagline: brandRes.data?.tagline || null,
    lastLearning: brandRes.data?.last_learning_extraction || null,
    stats: {
      totalGenerated: items.length,
      totalPublished: n,
      totalApproved: approved.length,
      approvalRate: items.length > 0 ? (approved.length / items.length) : 0,
      byPlatform,
      byType,
      avgEngagement,
      totalLikes,
      totalReach,
    },
    roi: {
      traditional: n * TRADITIONAL_COST_PER_POST,
      ai: parseFloat((n * AI_COST_PER_POST).toFixed(2)),
      savings: parseFloat((n * (TRADITIONAL_COST_PER_POST - AI_COST_PER_POST)).toFixed(2)),
    },
  }
}

function fmt(n: number) {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n)
}
function fmtDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}
function fmtPct(n: number | null) {
  if (n == null) return '—'
  return (n * 100).toFixed(1) + '%'
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getReportData(id)
  if (!data) notFound()

  const { client, tagline, lastLearning, stats, roi } = data
  const generatedAt = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

  const platformLabels: Record<string, string> = {
    instagram: 'Instagram',
    linkedin: 'LinkedIn',
    tiktok: 'TikTok',
    twitter: 'Twitter / X',
  }
  const typeLabels: Record<string, string> = {
    static: 'Static Image',
    carousel: 'Carousel',
    reel: 'Reel / Video',
    text: 'Text Post',
  }

  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans">
      {/* Print-hide navigation */}
      <div className="print:hidden bg-gray-100 px-6 py-3 flex items-center gap-4 text-sm">
        <Link href={`/clients/${id}`} className="text-blue-600 hover:underline">← Back to client</Link>
        <span className="text-gray-400">|</span>
        <span className="text-gray-500">Use Ctrl+P / Cmd+P to print or save as PDF</span>
      </div>

      <div className="max-w-3xl mx-auto px-8 py-12">
        {/* Header */}
        <div className="border-b-2 border-gray-900 pb-6 mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-1">AI Content Agency</p>
          <h1 className="text-3xl font-bold text-gray-900">{client.name}</h1>
          {tagline && <p className="text-gray-500 mt-1 italic">{tagline}</p>}
          <p className="text-sm text-gray-400 mt-3">Report generated {generatedAt}</p>
        </div>

        {/* Content delivery */}
        <section className="mb-10">
          <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-700 mb-4">Content Delivery</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Posts Published" value={String(stats.totalPublished)} />
            <Stat label="Total Generated" value={String(stats.totalGenerated)} />
            <Stat label="Approval Rate" value={fmtPct(stats.approvalRate)} />
            <Stat label="AI Learning Updated" value={lastLearning ? fmtDate(lastLearning) : 'Pending'} />
          </div>
        </section>

        {/* Platform & type breakdown */}
        {(Object.keys(stats.byPlatform).length > 0 || Object.keys(stats.byType).length > 0) && (
          <section className="mb-10">
            <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-700 mb-4">Content Mix</h2>
            <div className="grid grid-cols-2 gap-8">
              {Object.keys(stats.byPlatform).length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400 mb-2">By Platform</p>
                  {Object.entries(stats.byPlatform).map(([p, n]) => (
                    <div key={p} className="flex justify-between border-b border-gray-100 py-1.5 text-sm">
                      <span>{platformLabels[p] || p}</span>
                      <span className="font-semibold">{n} posts</span>
                    </div>
                  ))}
                </div>
              )}
              {Object.keys(stats.byType).length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-400 mb-2">By Format</p>
                  {Object.entries(stats.byType).map(([t, n]) => (
                    <div key={t} className="flex justify-between border-b border-gray-100 py-1.5 text-sm">
                      <span>{typeLabels[t] || t}</span>
                      <span className="font-semibold">{n} posts</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Engagement */}
        {(stats.avgEngagement != null || stats.totalLikes > 0 || stats.totalReach > 0) && (
          <section className="mb-10">
            <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-700 mb-4">Engagement</h2>
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Avg Engagement" value={fmtPct(stats.avgEngagement)} />
              <Stat label="Total Likes" value={stats.totalLikes > 0 ? stats.totalLikes.toLocaleString() : '—'} />
              <Stat label="Total Reach" value={stats.totalReach > 0 ? stats.totalReach.toLocaleString() : '—'} />
            </div>
          </section>
        )}

        {/* ROI */}
        {stats.totalPublished > 0 && (
          <section className="mb-10">
            <h2 className="text-lg font-semibold uppercase tracking-wide text-gray-700 mb-4">Cost Savings vs Traditional Agency</h2>
            <div className="bg-gray-50 rounded-xl p-6">
              <div className="flex justify-between py-2 border-b border-gray-200 text-sm">
                <span className="text-gray-500">Traditional agency ({fmt(TRADITIONAL_COST_PER_POST)}/post × {stats.totalPublished} posts)</span>
                <span className="font-medium">{fmt(roi.traditional)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-200 text-sm">
                <span className="text-gray-500">AI-powered service ({fmt(AI_COST_PER_POST)}/post × {stats.totalPublished} posts)</span>
                <span className="font-medium">{fmt(roi.ai)}</span>
              </div>
              <div className="flex justify-between py-3 text-base font-bold">
                <span>Estimated savings</span>
                <span className="text-green-600">{fmt(roi.savings)}</span>
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Traditional agency cost estimate based on industry average of {fmt(TRADITIONAL_COST_PER_POST)} per managed post (content creation, scheduling, community management). AI cost includes caption generation, image synthesis, and automated publishing.
              </p>
            </div>
          </section>
        )}

        {/* Footer */}
        <div className="border-t border-gray-200 pt-6 text-xs text-gray-400">
          <p>Generated by AI Content Agency · {generatedAt} · Powered by Claude + fal.ai</p>
          {client.tier && <p className="mt-1">Plan: {client.tier.charAt(0).toUpperCase() + client.tier.slice(1)}</p>}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-lg px-4 py-4">
      <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  )
}
