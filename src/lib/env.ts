/**
 * src/lib/env.ts
 *
 * Validates all required environment variables at module load time.
 * Import this in any server-side module that always runs (e.g., layout.tsx server component).
 * Never import this from client-side code — it references secrets.
 *
 * Throws with a clear message on missing required vars so the app
 * fails fast at startup rather than crashing deep inside a route.
 */

const required = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ANTHROPIC_API_KEY',
  'FAL_API_KEY',
  'ELEVENLABS_API_KEY',
  'WEBHOOK_SECRET',
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
] as const

const optional = [
  'DEEPSEEK_API_KEY',
  'STRIPE_SECRET_KEY',
  'SENTRY_DSN',
  // Encrypts OAuth tokens at rest in social_accounts. Strongly recommended in
  // production — without it, tokens are stored in plaintext (see lib/crypto-tokens.ts).
  'TOKEN_ENCRYPTION_KEY',
] as const

function validateEnv() {
  const missing: string[] = []

  for (const key of required) {
    if (!process.env[key]) {
      missing.push(key)
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `[env] Missing required environment variables:\n  ${missing.join('\n  ')}\n\nAdd them to .env.local (development) or Vercel environment settings (production).`
    )
  }

  for (const key of optional) {
    if (!process.env[key]) {
      console.warn(`[env] Optional variable ${key} is not set — related features will be disabled.`)
    }
  }
}

// Validate at module load time (server-side only).
// In Edge Runtime, this runs per cold start.
if (typeof window === 'undefined') {
  validateEnv()
}

export {}
