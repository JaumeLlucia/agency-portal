import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import CalendarShell from './CalendarShell'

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
      .select('id, platform, content_type, status, caption, scheduled_at, pillar, title, direction, rationale, calendar_id')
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
  // These run on the server so they can use WEBHOOK_SECRET and service role key.

  async function activateCalendar(): Promise<{ success: boolean; error?: string; itemsActivated?: number }> {
    'use server'
    if (!calendarId) return { success: false, error: 'No calendar for this month' }
    const cs = await cookies()
    const db = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
    )
    const ts = new Date().toISOString()
    const { data: activated, error: itemsErr } = await db
      .from('content_items')
      .update({ status: 'pending_generation', updated_at: ts })
      .eq('calendar_id', calendarId)
      .eq('status', 'draft')
      .select('id')
    if (itemsErr) return { success: false, error: itemsErr.message }

    await db.from('content_calendars')
      .update({ status: 'approved', approved_at: ts, generation_triggered_at: ts, updated_at: ts })
      .eq('id', calendarId)

    // Fire-and-forget: kick off the first generation batch immediately
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
    fetch(`${appUrl}/api/webhooks/process-queue`, {
      method: 'POST',
      headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => {})

    revalidatePath(`/clients/${clientId}/calendar`)
    return { success: true, itemsActivated: activated?.length ?? 0 }
  }

  async function approveItem(itemId: string): Promise<{ success: boolean; error?: string; allDone?: boolean }> {
    'use server'
    const cs = await cookies()
    const db = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
    )
    const ts = new Date().toISOString()

    const { error } = await db
      .from('content_items')
      .update({ status: 'pending_generation', updated_at: ts })
      .eq('id', itemId)
      .eq('status', 'draft')
    if (error) return { success: false, error: error.message }

    // Check whether all draft items for this calendar are now resolved
    let allDone = false
    if (calendarId) {
      const { count: remaining } = await db
        .from('content_items')
        .select('*', { count: 'exact', head: true })
        .eq('calendar_id', calendarId)
        .eq('status', 'draft')

      if ((remaining ?? 1) === 0) {
        allDone = true
        await db.from('content_calendars')
          .update({ status: 'approved', approved_at: ts, generation_triggered_at: ts, updated_at: ts })
          .eq('id', calendarId)
      }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
    fetch(`${appUrl}/api/webhooks/process-queue`, {
      method: 'POST',
      headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => {})

    revalidatePath(`/clients/${clientId}/calendar`)
    return { success: true, allDone }
  }

  async function discardItem(itemId: string, note: string): Promise<{ success: boolean; error?: string }> {
    'use server'
    const cs = await cookies()
    const db = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => cs.getAll(), setAll: () => {} } }
    )
    const ts = new Date().toISOString()

    const { error } = await db
      .from('content_items')
      .update({ status: 'rejected', revision_notes: note || 'Discarded from calendar', updated_at: ts })
      .eq('id', itemId)
    if (error) return { success: false, error: error.message }

    // If no drafts remain but some are pending_generation, mark calendar as approved
    if (calendarId) {
      const [{ count: draftCount }, { count: pendingCount }] = await Promise.all([
        db.from('content_items').select('*', { count: 'exact', head: true }).eq('calendar_id', calendarId).eq('status', 'draft'),
        db.from('content_items').select('*', { count: 'exact', head: true }).eq('calendar_id', calendarId).eq('status', 'pending_generation'),
      ])
      if ((draftCount ?? 1) === 0 && (pendingCount ?? 0) > 0) {
        await db.from('content_calendars')
          .update({ status: 'approved', approved_at: ts, generation_triggered_at: ts, updated_at: ts })
          .eq('id', calendarId)
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
        fetch(`${appUrl}/api/webhooks/process-queue`, {
          method: 'POST',
          headers: { 'x-webhook-secret': process.env.WEBHOOK_SECRET || '', 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }).catch(() => {})
      }
    }

    revalidatePath(`/clients/${clientId}/calendar`)
    return { success: true }
  }

  async function rejectCalendar(feedback: string): Promise<{ success: boolean; error?: string }> {
    'use server'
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
  }

  async function generateCalendar(brief: string): Promise<{ success: boolean; error?: string; items_created?: number }> {
    'use server'
    // Call the generate endpoint internally — server actions run server-side so we use internal URL
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://agency-portal-chi.vercel.app'
    const secret = process.env.WEBHOOK_SECRET || ''
    try {
      const res = await fetch(`${appUrl}/api/calendars/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-secret': secret },
        body: JSON.stringify({ client_id: clientId, month: monthKey, brief }),
      })
      const data = await res.json()
      if (!res.ok) return { success: false, error: data.error || 'Generation failed' }
      revalidatePath(`/clients/${clientId}/calendar`)
      return { success: true, items_created: data.items_created }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  }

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
      onGenerateCalendar={generateCalendar}
    />
  )
}
