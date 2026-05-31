/**
 * src/lib/oauth-state.ts
 *
 * HMAC-signed, time-limited `state` for OAuth flows (Instagram Login).
 *
 * Previously `state` was just base64url(clientId) — forgeable, so a third party
 * could drive the callback and bind an attacker-controlled account to a victim's
 * client (OAuth CSRF). We now sign the state with HMAC-SHA256 keyed on
 * WEBHOOK_SECRET and embed an issued-at timestamp, then verify both the signature
 * and freshness on the callback. Stateless (no session/DB store) so it works
 * across serverless instances and cold starts.
 *
 * Node runtime only (node:crypto). Never import from middleware / edge code.
 */

import crypto from 'node:crypto'

const DOMAIN = 'ig-oauth-state:v1'
const DEFAULT_TTL_MS = 10 * 60 * 1000 // 10 minutes

function signingKey(): string {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) {
    console.warn('[oauth-state] WEBHOOK_SECRET not set — OAuth state signing is weak')
    return 'insecure-dev-fallback'
  }
  return secret
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', signingKey()).update(`${DOMAIN}.${payload}`).digest('base64url')
}

/** Builds a signed state string carrying the client_id and an issued-at timestamp. */
export function signState(clientId: string): string {
  const body = { c: clientId, t: Date.now(), n: crypto.randomBytes(8).toString('hex') }
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url')
  return `${payload}.${sign(payload)}`
}

/** Verifies signature + freshness; returns the client_id, or null if invalid/expired. */
export function verifyState(state: string | null | undefined, maxAgeMs = DEFAULT_TTL_MS): string | null {
  if (!state || !state.includes('.')) return null
  const [payload, sig] = state.split('.')
  if (!payload || !sig) return null

  const expected = sign(payload)
  // timingSafeEqual throws if the buffers differ in length — guard first.
  if (sig.length !== expected.length) return null
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null

  try {
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!body?.c || typeof body.t !== 'number') return null
    if (Date.now() - body.t > maxAgeMs) return null
    return String(body.c)
  } catch {
    return null
  }
}
