import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// ─── In-memory sliding-window rate limiter ─────────────────────────────────
//
// IMPORTANT: This uses module-level state inside the Edge Runtime V8 isolate.
// State is NOT shared across Vercel's edge nodes and resets on cold starts.
// This provides best-effort burst protection within a single node. It is
// intentionally free (no external KV store). For production-grade distributed
// rate limiting, replace with @upstash/ratelimit + Redis.
//
const WINDOW_MS = 60_000 // 1-minute sliding window

interface WindowEntry { count: number; resetAt: number }
const windows = new Map<string, WindowEntry>()

// Prevent unbounded Map growth by pruning expired entries every 500 requests.
let pruneCounter = 0
function pruneExpired() {
  if (++pruneCounter % 500 !== 0) return
  const now = Date.now()
  for (const [key, entry] of windows) {
    if (now > entry.resetAt) windows.delete(key)
  }
}

/**
 * Returns whether the request is allowed. Mutates the Map on allow.
 * Returns retryAfter (seconds) when blocked so the caller can set Retry-After.
 */
function checkLimit(
  ip: string,
  prefix: string,
  limit: number
): { allowed: boolean; retryAfter: number } {
  pruneExpired()
  const key = `${prefix}:${ip}`
  const now = Date.now()
  const entry = windows.get(key)

  if (!entry || now > entry.resetAt) {
    windows.set(key, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true, retryAfter: 0 }
  }
  if (entry.count >= limit) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) }
  }
  entry.count++
  return { allowed: true, retryAfter: 0 }
}

function getIP(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1'
  )
}

// ─── Route tier matchers ────────────────────────────────────────────────────

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/clients(.*)',
  '/portal(.*)',
])

// Generation endpoints: expensive AI calls — tightest limit
const isGenerationRoute = createRouteMatcher([
  '/api/content/generate(.*)',
  '/api/content/generate-image(.*)',
  '/api/content/generate-carousel(.*)',
  '/api/content/generate-script(.*)',
  '/api/content/generate-video(.*)',
  '/api/content/generate-voiceover(.*)',
  '/api/content/generate-music(.*)',
  '/api/content/generate-sfx(.*)',
  '/api/content/assemble-video(.*)',
  '/api/calendars/generate(.*)',
])

// Webhook endpoints from n8n server
const isWebhookRoute = createRouteMatcher(['/api/webhooks(.*)'])

// Truly public: no auth required
const isPublicRoute = createRouteMatcher([
  '/',
  '/signup(.*)',
  '/privacy(.*)',
  '/terms(.*)',
  '/api/health(.*)',
  '/api/auth/(.*)',
  '/api/csp-report(.*)',
  '/api/stripe/checkout-public(.*)',
  '/api/stripe/session-status(.*)',
  '/api/contact(.*)',
])

// ─── Middleware ─────────────────────────────────────────────────────────────

export default clerkMiddleware(async (auth, request) => {
  const ip = getIP(request)

  // Determine rate limit tier
  let prefix: string
  let limit: number

  if (isPublicRoute(request)) {
    prefix = 'pub'; limit = 60
  } else if (isGenerationRoute(request)) {
    prefix = 'gen'; limit = 10
  } else if (isWebhookRoute(request)) {
    prefix = 'wh'; limit = 30
  } else {
    prefix = 'api'; limit = 120
  }

  const { allowed, retryAfter } = checkLimit(ip, prefix, limit)
  if (!allowed) {
    return new NextResponse(
      JSON.stringify({ error: 'Too many requests', code: 'RATE_LIMITED' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(retryAfter),
        },
      }
    )
  }

  if (isProtectedRoute(request)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
