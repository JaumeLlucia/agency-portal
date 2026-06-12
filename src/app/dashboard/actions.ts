'use server'

/**
 * Consolidated dashboard Kanban actions. Wraps the existing per-item API
 * routes (approve-brief, discard, forward-to-client, finalize, revise-brief)
 * behind a single entry point that returns a checked result, so the client
 * board can drive optimistic moves with compare-and-revert on failure.
 */

import { revalidatePath } from 'next/cache'
import { currentUser } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase-server'

export type MoveAction =
  | 'approve-brief'
  | 'retry'
  | 'discard'
  | 'forward-to-client'
  | 'finalize'
  | 'revise-brief'

export type MoveItemResult = {
  ok: boolean
  error?: string
  item?: Record<string, any>
  status?: string
}

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
}

/**
 * Verifies the current Clerk session belongs to an operator (not a client).
 * This action calls item endpoints with the webhook secret, so without this
 * guard a client session could bypass normal auth on those routes.
 */
async function assertOperator(): Promise<boolean> {
  const user = await currentUser()
  if (!user) return false
  const email = user.emailAddresses[0]?.emailAddress
  if (!email) return false
  const supabase = createServiceClient()
  const { data: clientRow } = await supabase
    .from('clients')
    .select('id')
    .eq('email', email)
    .maybeSingle()
  return !clientRow
}

const ENDPOINTS: Record<MoveAction, string> = {
  'approve-brief': 'approve-brief',
  retry: 'approve-brief',
  discard: 'discard',
  'forward-to-client': 'forward-to-client',
  finalize: 'finalize',
  'revise-brief': 'revise-brief',
}

async function callItemEndpoint(itemId: string, suffix: string, body: Record<string, any>): Promise<MoveItemResult> {
  try {
    const res = await fetch(`${appUrl()}/api/content/items/${itemId}/${suffix}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { ok: false, error: data.error || `Request failed (${res.status})` }
    }
    return { ok: true, item: data.item, status: data.status }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error' }
  }
}

/**
 * Moves an item to a new pipeline stage from the dashboard Kanban board.
 * `retry` and `approve-brief` hit the same endpoint — approve-brief resets
 * stuck/failed items back to pending_generation and re-fires generation.
 */
export async function moveItem(itemId: string, action: MoveAction, notes?: string): Promise<MoveItemResult> {
  if (!itemId) return { ok: false, error: 'Missing item id' }
  if (!await assertOperator()) return { ok: false, error: 'Unauthorized' }

  if (action === 'revise-brief' && !notes?.trim()) {
    return { ok: false, error: 'Revision notes are required' }
  }

  const suffix = ENDPOINTS[action]
  if (!suffix) return { ok: false, error: `Unknown action: ${action}` }

  const body =
    action === 'revise-brief' ? { notes } :
    action === 'discard' && notes ? { reason: notes } :
    {}

  const result = await callItemEndpoint(itemId, suffix, body)
  revalidatePath('/dashboard')
  return result
}
