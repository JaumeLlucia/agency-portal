export type Agency = {
  id: string
  name: string
  owner_email: string
  created_at: string
}

export type Client = {
  id: string
  agency_id: string
  client_user_id: string | null
  name: string
  industry: string | null
  tier: 'starter' | 'growth' | 'pro' | null
  status: 'active' | 'paused' | 'churned'
  stripe_customer_id: string | null
  onboarded_at: string | null
  created_at: string
}

export type BrandProfile = {
  id: string
  client_id: string
  tagline: string | null
  target_audience: string | null
  voice_adjectives: string[] | null
  words_to_avoid: string[] | null
  sample_posts: string[] | null
  forbidden_topics: string[] | null
  primary_color: string | null
  secondary_color: string | null
  accent_color: string | null
  font_primary: string | null
  visual_style: string | null
  logo_url: string | null
  content_pillars: string[] | null
  cta_preferences: string[] | null
  competitor_handles: string[] | null
  platforms: Platform[]
  approved_count: number
  revision_count: number
  last_updated: string
  created_at: string
}

export type Platform = {
  platform: string
  handle: string
  posts_per_week: number
}

export type ContentCalendar = {
  id: string
  client_id: string
  month: string
  status: 'draft' | 'approved' | 'in_production' | 'delivered'
  themes: string[] | null
  notes: string | null
  generated_at: string
  approved_at: string | null
}

export type ContentItem = {
  id: string
  client_id: string
  calendar_id: string | null
  content_type: 'post' | 'reel' | 'story' | 'newsletter' | 'ad'
  platform: 'instagram' | 'linkedin' | 'facebook' | 'tiktok' | 'twitter' | 'email'
  pillar: string | null
  caption: string | null
  hashtags: string[] | null
  image_url: string | null
  video_url: string | null
  thumbnail_url: string | null
  model_used: string | null
  image_model: string | null
  generation_cost: number | null
  prompt_version: string | null
  scheduled_at: string | null
  published_at: string | null
  status: 'generated' | 'in_review' | 'client_review' | 'approved' | 'revision_requested' | 'published' | 'rejected'
  revision_notes: string | null
  approval_notes: string | null
  reach: number | null
  impressions: number | null
  engagement_rate: number | null
  likes: number | null
  comments: number | null
  shares: number | null
  created_at: string
  updated_at: string
}

export type RevisionThread = {
  id: string
  item_id: string
  author_role: 'agency' | 'client'
  message: string
  created_at: string
}

export type GenerationJob = {
  id: string
  client_id: string | null
  item_id: string | null
  job_type: string | null
  model: string | null
  input_tokens: number | null
  output_tokens: number | null
  cost_eur: number | null
  status: 'pending' | 'completed' | 'failed'
  error_message: string | null
  triggered_by: string | null
  created_at: string
}