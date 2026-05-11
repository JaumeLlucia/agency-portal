/**
 * src/lib/item-auth.ts
 *
 * Shared authentication helper for content_items lifecycle endpoints.
 *
 * Returns a unified "actor" — operator OR client OR webhook — and verifies
 * they have permission to act on the given item. Operator (the agency
 * admin) can act on any item; a client can act only on items belonging to
 * their client_id; the webhook secret bypasses both for n8n calls.
 */

import { currentUser } from '@clerk/nextjs/server'
import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'

export type Actor =
  | { kind: 'operator'; email: string }
  | { kind: 'client'; email: string; client_id: string }
  | { kind: 'webhook' }

export interface AuthResult {
  ok: boolean
  status?: number
  error?: string
  actor?: Actor
}

function verifyWebhookSecret(req: NextRequest): boolean {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret) return process.env.NODE_ENV === 'development'
  const incoming = req.headers.get('x-webhook-secret') || ''
  if (!incoming) return false
  try {
    const a = Buffer.from(incoming)
    const b = Buffer.from(secret)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/**
 * Identifies the actor making the request.
 * Returns either { kind: 'webhook' }, { kind: 'operator' }, or { kind: 'client', client_id }.
 *
 * Convention: any user whose email matches a clients.email row is treated as a CLIENT.
 * All other authenticated users are treated as OPERATOR (the agency admin).
 * This matches the existing /api/portal/* pattern.
 */
export async function identifyActor(req: NextRequest): Promise<AuthResult> {
  if (verifyWebhookSecret(req)) {
    return { ok: true, actor: { kind: 'webhook' } }
  }

  const user = await currentUser()
  if (!user) {
    return { ok: false, status: 401, error: 'Unauthorized' }
  }
  const email = user.emailAddresses[0]?.emailAddress
  if (!email) {
    return { ok: false, status: 400, error: 'No email on user' }
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .maybeSingle()

  if (client) {
    return { ok: true, actor: { kind: 'client', email, client_id: client.id } }
  }
  return { ok: true, actor: { kind: 'operator', email } }
}

/**
 * Verifies the actor can act on the given item. Loads the item row and
 * returns it on success.
 */
export async function loadItemForActor(
  actor: Actor,
  item_id: string,
): Promise<{ ok: boolean; status?: number; error?: string; item?: any }> {
  if (!item_id) return { ok: false, status: 400, error: 'item_id required' }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
  const { data: item } = await supabase
    .from('content_items')
    .select('*')
    .eq('id', item_id)
    .maybeSingle()

  if (!item) return { ok: false, status: 404, error: 'Item not found' }

  if (actor.kind === 'client' && item.client_id !== actor.client_id) {
    return { ok: false, status: 403, error: 'Not your item' }
  }

  return { ok: true, item }
}

/**
 * Service-role Supabase client for mutations.
 */
export function getServiceSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

/**
 * Fires a POST to /api/webhooks/run-generation to start content generation
 * for a just-approved brief. Throws on any non-2xx response so the caller
 * can surface the error to the user instead of silently leaving the item
 * stuck at pending_generation.
 */
export async function fireRunGeneration(item_id: string): Promise<void> {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app').replace(/\/$/, '')
  const secret = process.env.WEBHOOK_SECRET || ''
  console.log(`[fireRunGeneration] triggering for item ${item_id} via ${appUrl}`)
  const res = await fetch(`${appUrl}/api/webhooks/run-generation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-secret': secret,
    },
    body: JSON.stringify({ item_id }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = (data as any).error || `HTTP ${res.status}`
    console.error(`[fireRunGeneration] run-generation returned ${res.status}: ${msg}`)
    throw new Error(`Generation trigger failed (${res.status}): ${msg}`)
  }
  console.log(`[fireRunGeneration] ok — dispatched_to=${(data as any).dispatched_to}`)
}
