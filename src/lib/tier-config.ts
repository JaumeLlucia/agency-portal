/**
 * Tier configuration — single source of truth for all tier rules.
 * To add a new platform or change post counts, edit ONLY this file.
 * All other code imports from here.
 */

export const ALL_PLATFORMS = ['instagram', 'tiktok', 'linkedin', 'facebook'] as const
export type Platform = (typeof ALL_PLATFORMS)[number]
export type Tier = 'starter' | 'growth' | 'pro'

export const TIER_CONFIG: Record<
  Tier,
  {
    posts_per_month: number
    max_platforms: number | null  // null = all platforms
    default_platforms: Platform[]
    // Content formats available on this tier. Reels and video require Growth+.
    allowed_content_types: readonly string[]
    price_eur: number
  }
> = {
  starter: {
    posts_per_month: 10,
    max_platforms: 1,
    default_platforms: ['instagram'],
    allowed_content_types: ['post', 'story', 'carousel'],
    price_eur: 299,
  },
  growth: {
    posts_per_month: 25,
    max_platforms: 2,
    default_platforms: ['instagram', 'tiktok'],
    allowed_content_types: ['post', 'story', 'carousel', 'reel', 'video'],
    price_eur: 599,
  },
  pro: {
    posts_per_month: 50,
    max_platforms: null,
    default_platforms: ['instagram', 'tiktok', 'linkedin', 'facebook'],
    allowed_content_types: ['post', 'story', 'carousel', 'reel', 'video', 'article'],
    price_eur: 999,
  },
}

export function isValidTier(t: string): t is Tier {
  return t in TIER_CONFIG
}

export function isValidPlatform(p: string): p is Platform {
  return (ALL_PLATFORMS as readonly string[]).includes(p)
}

export function getDefaultPlatforms(tier: Tier): Platform[] {
  return [...TIER_CONFIG[tier].default_platforms]
}

export function getPostsPerMonth(tier: Tier): number {
  return TIER_CONFIG[tier].posts_per_month
}

export function getAllowedContentTypes(tier: Tier): readonly string[] {
  return TIER_CONFIG[tier].allowed_content_types
}

export function getMaxPlatforms(tier: Tier): number {
  return TIER_CONFIG[tier].max_platforms ?? ALL_PLATFORMS.length
}

/** Enforces platform list against tier limits. Returns valid, capped list with at least one platform. */
export function sanitizePlatforms(platforms: string[], tier: Tier): Platform[] {
  const valid = platforms.filter(isValidPlatform)
  const max = getMaxPlatforms(tier)
  const capped = valid.slice(0, max)
  return capped.length > 0 ? capped : getDefaultPlatforms(tier)
}

export const TIER_LABELS: Record<Tier, string> = {
  starter: 'Starter',
  growth: 'Growth',
  pro: 'Pro',
}

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
}
