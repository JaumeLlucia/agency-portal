/**
 * src/lib/publish-auth.ts
 *
 * Access guard for the publish endpoints (/api/publish/*).
 *
 * These routes post publicly to a client's social accounts, so they must not be
 * callable anonymously. Two legitimate callers exist:
 *   1. Server-to-server schedulers (n8n publishing-queue, /api/publish/schedule)
 *      → authenticate with the WEBHOOK_SECRET header.
 *   2. The operator publishing from the content UI (browser fetch)
 *      → authenticated by their Clerk session cookie.
 *
 * Anything without a valid secret AND without a Clerk session is rejected.
 * Node runtime only.
 */

import { timingSafeEqual } from 'crypto'
import { auth } from '@clerk/nextjs/server'
import type { NextRequest } from 'next/server'

/**
 * General-purpose operator access guard (webhook-secret OR Clerk session).
 * Use this on any operator-facing API route that may also be called by n8n.
 */
export async function verifyOperatorAccess(req: NextRequest): Promise<boolean> {
  return verifyPublishAccess(req)
}

export async function verifyPublishAccess(req: NextRequest): Promise<boolean> {
  const incoming = req.headers.get('x-webhook-secret') || ''

  // Path 1: server-to-server with the webhook secret.
  if (incoming) {
    const secret = process.env.WEBHOOK_SECRET
    if (!secret) return process.env.NODE_ENV === 'development'
    try {
      return timingSafeEqual(Buffer.from(incoming), Buffer.from(secret))
    } catch {
      return false
    }
  }

  // Path 2: operator in the UI — require a signed-in Clerk session.
  try {
    const { userId } = await auth()
    return !!userId
  } catch {
    return false
  }
}
