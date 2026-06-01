// GET /api/clients/[id]/roi-report
//
// Returns structured ROI and content-performance data for a client.
// Used by the /clients/[id]/report printable page.
// Requires Clerk session auth (operator access only for now).

import { auth } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase-server'
import { NextResponse, type NextRequest } from 'next/server'

const TRADITIONAL_COST_PER_POST_EUR = 200  // industry average managed social media
const AI_COST_PER_POST_EUR = 0.5            // Anthropic caption + fal.ai image + compute

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id: clientId } = await params
  const supabase = createServiceClient()

  const [clientRes, itemsRes, brandRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, tier, plan, status, created_at')
      .eq('id', clientId)
      .single(),
    supabase
      .from('content_items')
      .select('id, platform, content_type, status, pillar, published_at, likes, reach, engagement_rate, created_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false }),
    supabase
      .from('brand_profiles')
      .select('tagline, last_learning_extraction')
      .eq('client_id', clientId)
      .single(),
  ])

  if (clientRes.error || !clientRes.data) {
    return NextResponse.json({ error: 'Client not found' }, { status: 404 })
  }

  const client = clientRes.data
  const items = itemsRes.data || []

  const published = items.filter(i => i.status === 'published')
  const approved = items.filter(i => i.status === 'approved' || i.status === 'published')
  const revisions = items.filter(i => i.status === 'revision_requested')

  // Content breakdown
  const byPlatform: Record<string, number> = {}
  const byType: Record<string, number> = {}
  for (const item of published) {
    byPlatform[item.platform] = (byPlatform[item.platform] || 0) + 1
    byType[item.content_type] = (byType[item.content_type] || 0) + 1
  }

  // Engagement metrics (only from items that have analytics data)
  const withEngagement = published.filter(i => i.engagement_rate != null && i.engagement_rate > 0)
  const withLikes = published.filter(i => i.likes != null && i.likes > 0)
  const withReach = published.filter(i => i.reach != null && i.reach > 0)
  const avgEngagementRate = withEngagement.length > 0
    ? withEngagement.reduce((sum, i) => sum + (i.engagement_rate || 0), 0) / withEngagement.length
    : null
  const totalLikes = withLikes.reduce((sum, i) => sum + (i.likes || 0), 0)
  const totalReach = withReach.reduce((sum, i) => sum + (i.reach || 0), 0)

  // Earliest published date for period calculation
  const firstPublished = published.length > 0
    ? published.reduce((earliest, i) => {
        if (!i.published_at) return earliest
        return !earliest || i.published_at < earliest ? i.published_at : earliest
      }, null as string | null)
    : null

  const totalPublished = published.length
  const traditionalCost = totalPublished * TRADITIONAL_COST_PER_POST_EUR
  const aiCost = Math.max(totalPublished * AI_COST_PER_POST_EUR, 0)

  return NextResponse.json({
    client: {
      id: client.id,
      name: client.name,
      tier: client.tier || client.plan || 'starter',
      tagline: brandRes.data?.tagline || null,
      client_since: client.created_at,
    },
    period: {
      from: firstPublished || client.created_at,
      to: new Date().toISOString(),
    },
    content: {
      total_generated: items.length,
      total_published: totalPublished,
      total_approved: approved.length,
      total_revision_requested: revisions.length,
      approval_rate: items.length > 0 ? approved.length / items.length : 0,
      by_platform: byPlatform,
      by_type: byType,
    },
    engagement: {
      avg_engagement_rate: avgEngagementRate,
      total_likes: totalLikes,
      total_reach: totalReach,
      posts_with_analytics: withEngagement.length,
    },
    learning: {
      last_extraction: brandRes.data?.last_learning_extraction || null,
    },
    roi: {
      traditional_cost_estimate: traditionalCost,
      ai_cost_estimate: parseFloat(aiCost.toFixed(2)),
      estimated_savings: parseFloat((traditionalCost - aiCost).toFixed(2)),
      cost_per_post_traditional: TRADITIONAL_COST_PER_POST_EUR,
      cost_per_post_ai: AI_COST_PER_POST_EUR,
      currency: 'EUR',
    },
  })
}
