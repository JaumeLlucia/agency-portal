import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import CalendarShell from './CalendarShell'
export const maxDuration = 60

// Must be module-level, NOT inside the component body.
// Next.js cannot serialize function values in server action closures — if this
// were defined inside ClientCalendarPage, the four server actions that call it
// would close over a non-serializable function and crash at runtime with
// "An error occurred in the Server Components render."
async function callItemEndpoint(
  itemId: string,
  suffix: string,
  body: Record<string, unknown> = {}
): Promise<{ ok: boolean; error?: string; data?: unknown }> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
  try {
    const res = await fetch(`${appUrl}/api/content/items/${itemId}/${suffix}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': process.env.WEBHOOK_SECRET || '',
      },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, error: (data as any).error || `HTTP ${res.status}` }
    return { ok: true, data }
  } catch (e: unknown) {
    return { ok: false, error: (e as Error).message }
  }
}

export default async function ClientCalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ month?: string }>
}) {
  const { id: clientId } = await params
  const { month: monthParam } = await searchParams

  const now = new Date()
  let year = now.getFullYear()
  let month = now.getMonth()

  if (monthParam) {
    const [y, m] = monthParam.split('-').map(Number)
    if (!isNaN(y) && !isNaN(m)) { year = y; month = m - 1 }
  }

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0, 23, 59, 59)
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`

  function makeSupabase(cookieStore: Awaited<ReturnType<typeof cookies>>) {
    return createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
    )
  }

  const cookieStore = await cookies()
  const supabase = makeSupabase(cookieStore)

  const [clientRes, itemsRes, calendarRes] = await Promise.all([
    supabase.from('clients').select('id, name, tier').eq('id', clientId).single(),
    supabase.from('content_items')
      .select('id, platform, content_type, status, caption, scheduled_at, pillar, title, direction, rationale, calendar_id, brief_revision_count')
      .eq('client_id', clientId)
      .gte('scheduled_at', firstDay.toISOString())
      .lte('scheduled_at', lastDay.toISOString())
      .order('scheduled_at', { ascending: true }),
    supabase.from('content_calendars')
      .select('id, status, item_count, themes, campaign_direction, monthly_brief, approved_at, generation_triggered_at')
      .eq('client_id', clientId)
      .eq('month', monthKey)
      .maybeSingle(),
  ])

  const calendarId = calendarRes.data?.id

  // ── Server actions ────────────────────────────────────────────────────────

  async function activateCalendar(): Promise<{ success: boolean; error?: string; itemsActivated?: number }> {
    'use server'
    try {
      if (!calendarId) return { success: false, error: 'No calendar for this month' }
      const cs = await cookies()
      const db = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
      )
      const { data: drafts, error } = await db
        .from('content_items')
        .select('id')
        .eq('calendar_id', calendarId)
        .in('status', ['draft', 'pending_generation'])
      if (error) return { success: false, error: error.message }

      let count = 0
      await Promise.all(
        (drafts ?? []).map(async (d) => {
          const r = await callItemEndpoint(d.id, 'approve-brief')
          if (r.ok) count++
        })
      )

      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true, itemsActivated: count }
    } catch (err: unknown) {
      console.error('[activateCalendar]', err)
      return { success: false, error: (err as Error).message || 'Failed to start generation' }
    }
  }

  async function approveItem(itemId: string): Promise<{ success: boolean; error?: string; allDone?: boolean }> {
    'use server'
    try {
      const r = await callItemEndpoint(itemId, 'approve-brief')
      if (!r.ok) return { success: false, error: r.error }

      let allDone = false
      if (calendarId) {
        const cs = await cookies()
        const db = createServerClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!,
          { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
        )
        const { count: remaining } = await db
          .from('content_items')
          .select('*', { count: 'exact', head: true })
          .eq('calendar_id', calendarId)
          .eq('status', 'draft')
        allDone = (remaining ?? 1) === 0
      }

      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true, allDone }
    } catch (err: unknown) {
      console.error('[approveItem]', err)
      return { success: false, error: (err as Error).message || 'Approval failed' }
    }
  }

  async function reviseItemBrief(itemId: string, notes: string): Promise<{ success: boolean; error?: string }> {
    'use server'
    try {
      if (!notes?.trim()) return { success: false, error: 'Notes required' }
      const r = await callItemEndpoint(itemId, 'revise-brief', { notes })
      if (!r.ok) return { success: false, error: r.error }
      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true }
    } catch (err: unknown) {
      console.error('[reviseItemBrief]', err)
      return { success: false, error: (err as Error).message || 'Revision failed' }
    }
  }

  async function discardItem(itemId: string, note: string): Promise<{ success: boolean; error?: string }> {
    'use server'
    try {
      const r = await callItemEndpoint(itemId, 'discard', { reason: note })
      if (!r.ok) return { success: false, error: r.error }
      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true }
    } catch (err: unknown) {
      console.error('[discardItem]', err)
      return { success: false, error: (err as Error).message || 'Discard failed' }
    }
  }

  async function rejectCalendar(feedback: string): Promise<{ success: boolean; error?: string }> {
    'use server'
    try {
      if (!calendarId) return { success: false, error: 'No calendar' }
      const cs = await cookies()
      const db = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
      )
      const ts = new Date().toISOString()
      await db.from('content_calendars')
        .update({ status: 'rejected', feedback, rejected_at: ts, updated_at: ts })
        .eq('id', calendarId)
      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true }
    } catch (err: unknown) {
      console.error('[rejectCalendar]', err)
      return { success: false, error: (err as Error).message || 'Rejection failed' }
    }
  }

  // generateCalendar is now handled client-side in CalendarShell via fetch('/api/calendars/generate')

  return (
    <CalendarShell
      clientId={clientId}
      client={clientRes.data}
      items={itemsRes.data || []}
      calendar={calendarRes.data}
      year={year}
      month={month}
      monthKey={monthKey}
      onActivateAll={activateCalendar}
      onApproveItem={approveItem}
      onDiscardItem={discardItem}
      onRejectCalendar={rejectCalendar}
      onReviseItemBrief={reviseItemBrief}
    />
  )
}
