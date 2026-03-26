/**
 * src/lib/constants.ts
 *
 * Shared UI constants. Single source of truth for platform colors,
 * status colors, and other visual tokens used across pages.
 */

export const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#C4956A',
  linkedin: '#8AA8D4',
  tiktok: '#8DB4A0',
  facebook: '#7B8EC8',
  twitter: '#6BB5C8',
}

export const STATUS_COLORS: Record<string, string> = {
  draft: '#3a3a3a',
  scheduled: '#555',
  pending_generation: '#555',
  in_review: '#C4956A',
  approved: '#8DB4A0',
  published: '#8AA8D4',
  revision_requested: '#e87461',
  failed: '#e87461',
}
