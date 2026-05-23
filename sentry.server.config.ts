/**
 * sentry.server.config.ts
 *
 * Sentry initialization for Next.js server-side (Node.js + Edge).
 * Only activates when SENTRY_DSN is set — safe to deploy without it.
 *
 * To enable: add SENTRY_DSN to your .env.local or Vercel environment variables.
 * Get your DSN at https://sentry.io → Project Settings → Client Keys.
 */

import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN,

  // Skip initialization entirely if no DSN is configured.
  enabled: !!process.env.SENTRY_DSN,

  environment: process.env.NODE_ENV,

  // Git commit SHA from Vercel CI for release tracking.
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,

  // Capture all errors; 10% of traces (keep bundle/cost lean).
  tracesSampleRate: 0.1,
  sampleRate: 1.0,

  // Strip PII from events before sending.
  beforeSend(event) {
    if (event.request?.headers) {
      delete event.request.headers['cookie']
      delete event.request.headers['authorization']
      delete event.request.headers['x-webhook-secret']
    }
    return event
  },
})
