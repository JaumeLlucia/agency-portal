/**
 * sentry.edge.config.ts
 *
 * Sentry initialization for Next.js Edge Runtime (middleware, edge API routes).
 * Only activates when SENTRY_DSN is set.
 */

import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  enabled: !!process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
  tracesSampleRate: 0.1,
})
