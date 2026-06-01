/**
 * sentry.client.config.ts
 *
 * Sentry initialization for the browser (client bundle).
 * Only activates when SENTRY_DSN is set — safe to deploy without it.
 *
 * To enable: add SENTRY_DSN to Vercel environment variables (the
 * withSentryConfig build plugin injects it into the client bundle at
 * build time, so no NEXT_PUBLIC_ prefix is needed).
 */

import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  enabled: !!process.env.SENTRY_DSN,

  environment: process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,

  tracesSampleRate: 0.1,
  sampleRate: 1.0,

  beforeSend(event) {
    if (event.request?.headers) {
      delete event.request.headers['cookie']
      delete event.request.headers['authorization']
    }
    return event
  },
})
