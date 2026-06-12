'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'

const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#5E4B3B',
  tiktok:    '#6B7B84',
  linkedin:  '#2D4530',
  facebook:  '#6B7B84',
}

const TYPE_ICONS: Record<string, string> = {
  post:     '▪',
  carousel: '⊞',
  reel:     '▶',
  story:    '◎',
  video:    '▶',
  article:  '≡',
}

const STATUS_COLORS: Record<string, string> = {
  draft:              '#CEC8B5',
  pending_generation: '#2D4530',
  generating:         '#6B7B84',
  script_review:      '#5E4B3B',
  in_review:          '#5E4B3B',
  client_review:      '#6B7B84',
  revision_requested: '#9b3b2f',
  assembling:         '#6B7B84',
  approved:           '#2D4530',
  published:          '#2D4530',
  failed:             '#9b3b2f',
  discarded:          '#6B7B84',
  rejected:           '#6B7B84',
}

const STATUS_LABELS: Record<string, string> = {
  draft:              'Draft',
  pending_generation: 'Queued',
  generating:         'Generating',
  script_review:      'Script ready',
  in_review:          'In review',
  client_review:      'Client review',
  revision_requested: 'Needs revision',
  assembling:         'Assembling',
  approved:           'Approved',
  published:          'Published',
  failed:             'Failed',
  discarded:          'Discarded',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}
function formatShort(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// Terminal states — date no longer means anything once a post has gone out
// (or been killed), so these chips are not draggable/reschedulable.
const NON_DRAGGABLE_STATUSES = new Set(['published', 'discarded', 'rejected'])

function getChipStyle(item: Item, itemActions: Record<string, ItemAction>) {
  const localAct = itemActions[item.id]
  const effectiveStatus = localAct === 'approved'
    ? 'approved'
    : localAct === 'discarded'
      ? 'discarded'
      : item.status

  const statusColor = STATUS_COLORS[effectiveStatus] || '#6B7B84'

  const leftColor = ['approved', 'published'].includes(effectiveStatus)
    ? '#2D4530'
    : effectiveStatus === 'failed'
      ? '#9b3b2f'
      : effectiveStatus === 'in_review' || effectiveStatus === 'client_review' || effectiveStatus === 'script_review'
        ? '#5E4B3B'
        : PLATFORM_COLORS[item.platform] || '#6B7B84'

  const bgColor = ['approved', 'published'].includes(effectiveStatus)
    ? '#E1DBC9'
    : effectiveStatus === 'failed'
      ? '#E1DBC9'
      : effectiveStatus === 'in_review' || effectiveStatus === 'client_review' || effectiveStatus === 'script_review'
        ? '#E1DBC9'
        : effectiveStatus === 'pending_generation' || effectiveStatus === 'generating'
          ? '#E1DBC9'
          : effectiveStatus === 'discarded'
            ? '#F5F2EB'
            : `${PLATFORM_COLORS[item.platform] || '#6B7B84'}0d`

  return { effectiveStatus, statusColor, leftColor, bgColor }
}

function ChipContent({ item, statusColor, effectiveStatus }: { item: Item; statusColor: string; effectiveStatus: string }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px', marginBottom: '1px' }}>
        <span style={{ fontSize: '9px', color: PLATFORM_COLORS[item.platform] || '#6B7B84' }}>
          {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
        </span>
        <span style={{
          width: '5px', height: '5px', borderRadius: '50%',
          background: statusColor,
          display: 'inline-block', marginLeft: 'auto', flexShrink: 0,
        }} />
      </div>
      {(item.title || item.pillar) && (
        <div style={{
          fontSize: '9px', color: ['approved', 'published'].includes(effectiveStatus) ? '#2D4530' : '#6B7B84',
          overflow: 'hidden', display: '-webkit-box',
          WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const,
          lineHeight: '1.3',
        }}>
          {item.title || item.pillar}
        </div>
      )}
    </>
  )
}

function DraggableItemChip({
  item, itemActions, onSelect,
}: {
  item: Item
  itemActions: Record<string, ItemAction>
  onSelect: (item: Item) => void
}) {
  const disabled = NON_DRAGGABLE_STATUSES.has(item.status)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled })
  const { effectiveStatus, statusColor, leftColor, bgColor } = getChipStyle(item, itemActions)

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={e => { e.stopPropagation(); if (!isDragging) onSelect(item) }}
      style={{
        padding: '4px 6px', borderRadius: '4px',
        borderLeft: `2px solid ${leftColor}`,
        background: bgColor,
        opacity: isDragging ? 0.3 : (effectiveStatus === 'rejected' || effectiveStatus === 'discarded' ? 0.35 : 1),
        cursor: disabled ? 'pointer' : 'grab',
        touchAction: 'none',
      }}
    >
      <ChipContent item={item} statusColor={statusColor} effectiveStatus={effectiveStatus} />
    </div>
  )
}

function DroppableDayCell({
  day, isToday, isSelected, dayItems, itemActions, onSelectDay, onSelectItem,
}: {
  day: number
  isToday: boolean
  isSelected: boolean
  dayItems: Item[]
  itemActions: Record<string, ItemAction>
  onSelectDay: (day: number) => void
  onSelectItem: (item: Item) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day-${day}` })

  return (
    <div
      ref={setNodeRef}
      onClick={() => onSelectDay(day)}
      style={{
        minHeight: '120px',
        background: isOver ? '#E1DBC9' : (isSelected ? '#E1DBC9' : '#ffffff'),
        border: `1px solid ${isOver ? '#5E4B3B' : isSelected ? '#CEC8B5' : isToday ? '#CEC8B5' : '#E1DBC9'}`,
        borderRadius: '6px', padding: '6px',
        cursor: 'pointer',
        transition: 'background 0.1s, border-color 0.1s',
      }}
    >
      <div style={{
        fontSize: '11px', color: isToday ? '#3C3C3C' : '#CEC8B5',
        fontWeight: isToday ? '600' : '400', marginBottom: '5px',
        width: '20px', height: '20px', borderRadius: '50%',
        background: isToday ? '#CEC8B5' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {day}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {dayItems.map(item => (
          <DraggableItemChip key={item.id} item={item} itemActions={itemActions} onSelect={onSelectItem} />
        ))}
      </div>
    </div>
  )
}

type Item = {
  id: string
  platform: string
  content_type: string
  status: string
  caption?: string
  scheduled_at?: string
  pillar?: string
  title?: string
  direction?: string
  rationale?: string
  calendar_id?: string
  brief_revision_count?: number
}

type Calendar = {
  id: string
  status: string
  item_count?: number
  themes?: string[]
  campaign_direction?: string
  monthly_brief?: string
  approved_at?: string
  generation_triggered_at?: string
}

type ItemAction = 'idle' | 'approving' | 'approved' | 'discarding' | 'discarded' | 'revising' | 'revised'

type Props = {
  clientId: string
  client: { id: string; name: string; tier: string } | null
  items: Item[]
  calendar: Calendar | null
  year: number
  month: number
  monthKey: string
  onActivateAll: () => Promise<{ success: boolean; error?: string; itemsActivated?: number }>
  onApproveItem: (itemId: string) => Promise<{ success: boolean; error?: string; allDone?: boolean }>
  onDiscardItem: (itemId: string, note: string) => Promise<{ success: boolean; error?: string }>
  onRejectCalendar: (feedback: string) => Promise<{ success: boolean; error?: string }>
  onReviseItemBrief?: (itemId: string, notes: string) => Promise<{ success: boolean; error?: string }>
}

export default function CalendarShell({
  clientId, client, items, calendar, year, month, monthKey,
  onActivateAll, onApproveItem, onDiscardItem, onRejectCalendar,
  onReviseItemBrief,
}: Props) {
  const router = useRouter()

  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)

  // Monthly brief
  const [monthlyBrief, setMonthlyBrief] = useState(calendar?.monthly_brief || '')
  const [briefSaving, setBriefSaving] = useState(false)
  const [briefSaved, setBriefSaved] = useState(false)
  const [briefOpen, setBriefOpen] = useState(!!(calendar?.campaign_direction || calendar?.monthly_brief))

  // Per-item action states
  const [itemActions, setItemActions] = useState<Record<string, ItemAction>>({})
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({})
  const [discardOpen, setDiscardOpen] = useState<string | null>(null)
  const [reviseOpen, setReviseOpen] = useState<string | null>(null)
  const [reviseNotes, setReviseNotes] = useState<Record<string, string>>({})

  // Bulk activate
  const [activatingAll, setActivatingAll] = useState(false)
  const [activateError, setActivateError] = useState<string | null>(null)

  // Reject calendar
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [rejectFeedback, setRejectFeedback] = useState('')
  const [rejecting, setRejecting] = useState(false)

  // Generate calendar
  const [generatingCalendar, setGeneratingCalendar] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [generateBrief, setGenerateBrief] = useState('')

  // Drag-and-drop rescheduling — local items mirror the `items` prop but can
  // be optimistically mutated on drag/select before the server confirms.
  const [localItems, setLocalItems] = useState<Item[]>(items)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [reschedulingIds, setReschedulingIds] = useState<Set<string>>(new Set())
  const [rescheduleError, setRescheduleError] = useState<string | null>(null)

  useEffect(() => {
    setLocalItems(items)
  }, [items])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  // Calendar grid
  const today = new Date()
  const firstDay = new Date(year, month, 1)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startDow = firstDay.getDay()
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - startDow + 1
    return day >= 1 && day <= daysInMonth ? day : null
  })

  const itemsByDay: Record<number, Item[]> = {}
  localItems.forEach(item => {
    if (!item.scheduled_at) return
    const day = new Date(item.scheduled_at).getDate()
    if (!itemsByDay[day]) itemsByDay[day] = []
    itemsByDay[day].push(item)
  })

  // Include pending_generation items so stuck items can be retried from the UI
  const draftItems = localItems.filter(i => i.status === 'draft' || i.status === 'pending_generation')
  const inFlightItems = localItems.filter(i => i.status === 'generating')
  const failedItems = localItems.filter(i => i.status === 'failed')
  const generatedItems = localItems.filter(i =>
    ['script_review', 'in_review', 'client_review', 'revision_requested', 'assembling', 'approved', 'published'].includes(i.status)
  )
  const calendarApproved = calendar?.status === 'approved'
  const generationTriggered = !!calendar?.generation_triggered_at
  const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  const prevDate = new Date(year, month - 1, 1)
  const nextDate = new Date(year, month + 1, 1)
  const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`
  const nextKey = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`

  // Stats
  const platformCounts: Record<string, number> = {}
  const typeCounts: Record<string, number> = {}
  const pillarCounts: Record<string, number> = {}
  localItems.forEach(item => {
    if (item.status === 'rejected') return
    platformCounts[item.platform] = (platformCounts[item.platform] || 0) + 1
    typeCounts[item.content_type] = (typeCounts[item.content_type] || 0) + 1
    if (item.pillar) pillarCounts[item.pillar] = (pillarCounts[item.pillar] || 0) + 1
  })
  const totalItems = localItems.filter(i => i.status !== 'rejected').length

  // Count locally actioned draft items
  const locallyActioned = draftItems.filter(i =>
    itemActions[i.id] === 'approved' || itemActions[i.id] === 'discarded'
  ).length
  const allLocallyActioned = draftItems.length > 0 && locallyActioned === draftItems.length

  // When all items are locally actioned, refresh to show the new server state
  useEffect(() => {
    if (allLocallyActioned) {
      const t = setTimeout(() => router.refresh(), 600)
      return () => clearTimeout(t)
    }
  }, [allLocallyActioned, router])

  const detailItems = selectedDay ? (itemsByDay[selectedDay] || []) : []
  const panelItem = selectedItem

  async function saveMonthlyBrief() {
    if (!monthlyBrief.trim()) return
    setBriefSaving(true)
    try {
      await fetch('/api/portal/campaign-direction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: monthKey, direction: monthlyBrief, monthly_brief: monthlyBrief }),
      })
      setBriefSaved(true)
      setTimeout(() => setBriefSaved(false), 2500)
    } finally {
      setBriefSaving(false)
    }
  }

  async function handleApproveItem(itemId: string) {
    setItemActions(prev => ({ ...prev, [itemId]: 'approving' }))
    setActivateError(null)
    try {
      const result = await onApproveItem(itemId)
      if (result.success) {
        setItemActions(prev => ({ ...prev, [itemId]: 'approved' }))
        if (selectedItem?.id === itemId) setSelectedItem(null)
      } else {
        setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
        if (result.error) setActivateError(result.error)
      }
    } catch (err: unknown) {
      console.error('Approve error:', err)
      setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
      setActivateError((err as Error).message || 'Approval failed — please try again')
    }
  }

  async function handleDiscardItem(itemId: string) {
    const note = itemNotes[itemId] || ''
    setItemActions(prev => ({ ...prev, [itemId]: 'discarding' }))
    try {
      const result = await onDiscardItem(itemId, note)
      if (result.success) {
        setItemActions(prev => ({ ...prev, [itemId]: 'discarded' }))
        setDiscardOpen(null)
        if (selectedItem?.id === itemId) setSelectedItem(null)
      } else {
        setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
      }
    } catch (err: unknown) {
      console.error('Discard error:', err)
      setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
    }
  }

  async function handleReviseItemBrief(itemId: string) {
    if (!onReviseItemBrief) return
    const notes = (reviseNotes[itemId] || '').trim()
    if (!notes) return
    setItemActions(prev => ({ ...prev, [itemId]: 'revising' }))
    try {
      const result = await onReviseItemBrief(itemId, notes)
      if (result.success) {
        setReviseOpen(null)
        setReviseNotes(prev => ({ ...prev, [itemId]: '' }))
        setTimeout(() => router.refresh(), 400)
      } else {
        setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
      }
    } catch (err: unknown) {
      console.error('Revise error:', err)
      setItemActions(prev => ({ ...prev, [itemId]: 'idle' }))
    }
  }

  async function handleActivateAll() {
    setActivatingAll(true)
    setActivateError(null)
    try {
      const result = await onActivateAll()
      if (result.success) {
        setTimeout(() => router.refresh(), 800)
      } else {
        setActivateError(result.error || 'Failed to start generation')
        setActivatingAll(false)
      }
    } catch (err: unknown) {
      console.error('Activate all error:', err)
      setActivateError((err as Error).message || 'Failed to start generation — please try again')
      setActivatingAll(false)
    }
  }

  async function handleGenerateCalendar() {
    setGeneratingCalendar(true)
    setGenerateError(null)
    try {
      const res = await fetch('/api/calendars/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, month: monthKey, brief: generateBrief }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setGenerateError(data.error || `Generation failed (${res.status})`)
        setGeneratingCalendar(false)
        return
      }
      // Generation succeeded — items are already in the DB. One RSC refresh
      // to load them into the page. No polling needed.
      router.refresh()
    } catch (e: any) {
      setGenerateError(e.message || 'Network error')
      setGeneratingCalendar(false)
    }
  }

  async function handleRejectCalendar() {
    if (!rejectFeedback.trim()) return
    setRejecting(true)
    const result = await onRejectCalendar(rejectFeedback)
    if (result.success) {
      setShowRejectForm(false)
      setRejectFeedback('')
      router.refresh()
    }
    setRejecting(false)
  }

  // Optimistically move an item to `newIso`, persist via PATCH, and revert
  // (only if nothing else has moved it again in the meantime) on failure.
  async function persistReschedule(itemId: string, oldIso: string, newIso: string, itemLabel: string) {
    setLocalItems(prev => prev.map(i => i.id === itemId ? { ...i, scheduled_at: newIso } : i))
    setSelectedItem(prev => prev && prev.id === itemId ? { ...prev, scheduled_at: newIso } : prev)
    setRescheduleError(null)
    setReschedulingIds(prev => new Set(prev).add(itemId))

    try {
      const res = await fetch(`/api/content/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduled_at: newIso }),
      })
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}))
        throw new Error(data.error || `HTTP ${res.status}`)
      }
    } catch (err: unknown) {
      console.error('Reschedule error:', err)
      setLocalItems(prev => prev.map(i =>
        i.id === itemId && i.scheduled_at === newIso ? { ...i, scheduled_at: oldIso } : i
      ))
      setSelectedItem(prev => prev && prev.id === itemId && prev.scheduled_at === newIso ? { ...prev, scheduled_at: oldIso } : prev)
      setRescheduleError(`Couldn't move "${itemLabel}" to ${formatShort(newIso)} — reverted. ${(err as Error).message || 'Network error'}`)
    } finally {
      setReschedulingIds(prev => {
        const next = new Set(prev)
        next.delete(itemId)
        return next
      })
    }
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveDragId(String(event.active.id))
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveDragId(null)
    if (!over) return

    const itemId = String(active.id)
    const overId = String(over.id)
    if (!overId.startsWith('day-')) return

    const targetDay = parseInt(overId.slice(4), 10)
    if (isNaN(targetDay)) return

    const item = localItems.find(i => i.id === itemId)
    if (!item || !item.scheduled_at) return
    if (reschedulingIds.has(itemId)) return // a previous move for this item is still in flight

    const oldIso = item.scheduled_at
    const oldDate = new Date(oldIso)
    if (oldDate.getDate() === targetDay) return // dropped back on the same day — no-op

    const newDate = new Date(year, month, targetDay, oldDate.getHours(), oldDate.getMinutes(), oldDate.getSeconds())
    void persistReschedule(itemId, oldIso, newDate.toISOString(), item.title || item.content_type)
  }

  // Accessible alternative to drag — used by the "Scheduled for" select in the detail panel.
  function handleRescheduleToDay(itemId: string, targetDay: number) {
    const item = localItems.find(i => i.id === itemId)
    if (!item || !item.scheduled_at) return
    if (reschedulingIds.has(itemId)) return

    const oldIso = item.scheduled_at
    const oldDate = new Date(oldIso)
    if (oldDate.getDate() === targetDay) return

    const newDate = new Date(year, month, targetDay, oldDate.getHours(), oldDate.getMinutes(), oldDate.getSeconds())
    void persistReschedule(itemId, oldIso, newDate.toISOString(), item.title || item.content_type)
  }

  const section: React.CSSProperties = {
    background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '12px',
    padding: '20px 24px', marginBottom: '16px',
  }

  const activeDragItem = activeDragId ? localItems.find(i => i.id === activeDragId) : null
  const overlayStyle = activeDragItem ? getChipStyle(activeDragItem, itemActions) : null

  return (
    <div style={{ minHeight: '100vh', background: '#F5F2EB', color: '#3C3C3C', fontFamily: 'system-ui, sans-serif' }}>

      {/* Nav */}
      <div style={{ borderBottom: '1px solid #CEC8B5', padding: '14px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <Link href="/dashboard" style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>← Dashboard</Link>
          <span style={{ color: '#CEC8B5' }}>|</span>
          <Link href={`/clients/${clientId}`} style={{ color: '#6B7B84', fontSize: '13px', textDecoration: 'none' }}>{client?.name || '…'}</Link>
          <span style={{ color: '#CEC8B5' }}>|</span>
          <span style={{ fontSize: '13px', color: '#6B7B84' }}>Calendar</span>
        </div>
        <Link href={`/clients/${clientId}/content/new`} style={{
          padding: '7px 14px', border: '1px solid #CEC8B5', borderRadius: '8px',
          color: '#6B7B84', fontSize: '12px', textDecoration: 'none',
        }}>
          + Add post
        </Link>
      </div>

      <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '28px 24px' }}>

        {/* Month nav + status badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <Link href={`?month=${prevKey}`} style={{ color: '#6B7B84', fontSize: '18px', textDecoration: 'none', lineHeight: 1 }}>‹</Link>
            <h1 style={{ fontSize: '20px', fontWeight: '400', margin: 0 }}>{monthName}</h1>
            <Link href={`?month=${nextKey}`} style={{ color: '#6B7B84', fontSize: '18px', textDecoration: 'none', lineHeight: 1 }}>›</Link>

            {calendar && (
              <span style={{
                fontSize: '11px', padding: '3px 10px', borderRadius: '5px',
                background: generationTriggered ? '#E1DBC9' : draftItems.length > 0 ? '#E1DBC9' : '#F5F2EB',
                color: generationTriggered ? '#2D4530' : draftItems.length > 0 ? '#5E4B3B' : '#6B7B84',
                border: `1px solid ${generationTriggered ? '#2D453044' : draftItems.length > 0 ? '#5E4B3B33' : '#CEC8B5'}`,
              }}>
                {generationTriggered
                  ? `Generating content…`
                  : draftItems.length > 0
                    ? `${draftItems.length} items awaiting approval`
                    : 'No calendar yet'}
              </span>
            )}
          </div>

          {/* Action buttons — shown when there are unapproved draft items */}
          {draftItems.length > 0 && !generationTriggered && calendar?.id && (
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              {draftItems.length > 1 && locallyActioned < draftItems.length && (
                <button
                  onClick={() => setShowRejectForm(v => !v)}
                  style={{ padding: '7px 14px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}
                >
                  Reject & regenerate
                </button>
              )}
              <button
                onClick={handleActivateAll}
                disabled={activatingAll || allLocallyActioned}
                style={{
                  padding: '7px 18px',
                  background: allLocallyActioned ? '#E1DBC9' : '#E1DBC9',
                  border: `1px solid ${allLocallyActioned ? '#2D453044' : '#2D453033'}`,
                  borderRadius: '8px', color: '#2D4530',
                  fontSize: '12px', cursor: activatingAll ? 'not-allowed' : 'pointer',
                  opacity: activatingAll ? 0.7 : 1,
                }}
              >
                {activatingAll ? 'Starting…' : allLocallyActioned ? 'All approved ✓' : 'Approve all & generate'}
              </button>
            </div>
          )}
        </div>

        {activateError && (
          <div style={{ padding: '10px 16px', background: '#E1DBC9', border: '1px solid #9b3b2f33', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', color: '#9b3b2f' }}>
            {activateError}
          </div>
        )}

        {rescheduleError && (
          <div style={{ padding: '10px 16px', background: '#E1DBC9', border: '1px solid #9b3b2f33', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', color: '#9b3b2f', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <span>{rescheduleError}</span>
            <button onClick={() => setRescheduleError(null)} style={{ background: 'none', border: 'none', color: '#9b3b2f', fontSize: '14px', cursor: 'pointer', flexShrink: 0, lineHeight: 1 }}>×</button>
          </div>
        )}

        {/* Reject form */}
        {showRejectForm && (
          <div style={{ ...section, borderColor: '#CEC8B5', marginBottom: '16px' }}>
            <div style={{ fontSize: '13px', color: '#5E4B3B', marginBottom: '10px' }}>Describe what should change in the regenerated calendar:</div>
            <textarea
              value={rejectFeedback}
              onChange={e => setRejectFeedback(e.target.value)}
              placeholder="e.g. Too many promotional posts. Add more educational content. Include the product launch on the 20th."
              style={{
                width: '100%', minHeight: '72px', background: '#F5F2EB',
                border: '1px solid #CEC8B5', borderRadius: '8px',
                color: '#3C3C3C', fontSize: '13px', padding: '10px 12px',
                resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
              <button onClick={() => setShowRejectForm(false)} style={{ padding: '7px 14px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
              <button
                onClick={handleRejectCalendar}
                disabled={rejecting || !rejectFeedback.trim()}
                style={{ padding: '7px 18px', background: '#E1DBC9', border: '1px solid #9b3b2f44', borderRadius: '8px', color: '#9b3b2f', fontSize: '12px', cursor: 'pointer', opacity: rejecting || !rejectFeedback.trim() ? 0.6 : 1 }}
              >
                {rejecting ? 'Sending…' : 'Reject & flag for regeneration'}
              </button>
            </div>
          </div>
        )}

        {/* Distribution overview */}
        {totalItems > 0 && (
          <div style={{ ...section, padding: '16px 20px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '32px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#6B7B84', marginBottom: '10px' }}>PLATFORM</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {Object.entries(platformCounts).sort((a, b) => b[1] - a[1]).map(([p, n]) => (
                    <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: PLATFORM_COLORS[p] || '#6B7B84' }} />
                      <span style={{ fontSize: '12px', color: '#5E4B3B', textTransform: 'capitalize' }}>{p}</span>
                      <span style={{ fontSize: '12px', color: '#6B7B84' }}>{n}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#6B7B84', marginBottom: '10px' }}>FORMAT</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).map(([t, n]) => (
                    <div key={t} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span style={{ fontSize: '11px', color: '#6B7B84' }}>{TYPE_ICONS[t] || '▪'}</span>
                      <span style={{ fontSize: '12px', color: '#5E4B3B', textTransform: 'capitalize' }}>{t}</span>
                      <span style={{ fontSize: '12px', color: '#6B7B84' }}>{n}</span>
                    </div>
                  ))}
                </div>
              </div>
              {Object.keys(pillarCounts).length > 0 && (
                <div>
                  <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#6B7B84', marginBottom: '10px' }}>PILLARS</div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {Object.entries(pillarCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, n]) => (
                      <div key={p} style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '4px', background: '#E1DBC9', border: '1px solid #CEC8B5', color: '#6B7B84', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>{p}</span><span style={{ color: '#CEC8B5' }}>{n}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                <div style={{ fontSize: '28px', fontWeight: '300', color: '#6B7B84', lineHeight: 1 }}>{totalItems}</div>
                <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', marginTop: '2px' }}>TOTAL PIECES</div>
              </div>
            </div>
            {calendar?.themes && calendar.themes.length > 0 && (
              <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #CEC8B5', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#6B7B84' }}>THEMES:</span>
                {calendar.themes.map((t: string) => (
                  <span key={t} style={{ fontSize: '11px', padding: '2px 10px', borderRadius: '20px', background: '#E1DBC9', border: '1px solid #CEC8B5', color: '#6B7B84' }}>{t}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Monthly strategy brief */}
        <div style={{ marginBottom: '16px' }}>
          <button
            onClick={() => setBriefOpen(v => !v)}
            style={{
              width: '100%', padding: '12px 20px', background: '#ffffff',
              border: '1px solid #CEC8B5', borderRadius: briefOpen ? '12px 12px 0 0' : '12px',
              color: '#6B7B84', fontSize: '12px', cursor: 'pointer', textAlign: 'left',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}
          >
            <span style={{ letterSpacing: '1.5px', textTransform: 'uppercase', fontSize: '10px' }}>
              Monthly strategy brief
              {(calendar?.campaign_direction || monthlyBrief) && (
                <span style={{ marginLeft: '8px', color: '#5E4B3B', fontWeight: '500' }}>●</span>
              )}
            </span>
            <span style={{ fontSize: '11px', color: '#CEC8B5' }}>{briefOpen ? '▲' : '▼'}</span>
          </button>
          {briefOpen && (
            <div style={{ padding: '16px 20px', background: '#ffffff', border: '1px solid #CEC8B5', borderTop: 'none', borderRadius: '0 0 12px 12px' }}>
              {calendar?.campaign_direction && (
                <div style={{ marginBottom: '12px', padding: '10px 14px', background: '#F5F2EB', borderRadius: '8px', border: '1px solid #CEC8B5' }}>
                  <div style={{ fontSize: '10px', color: '#6B7B84', letterSpacing: '1px', marginBottom: '4px' }}>CLIENT BRIEF</div>
                  <div style={{ fontSize: '13px', color: '#6B7B84', lineHeight: '1.6' }}>{calendar.campaign_direction}</div>
                </div>
              )}
              <div style={{ fontSize: '11px', color: '#6B7B84', marginBottom: '8px' }}>Operator strategy notes — included in generation:</div>
              <textarea
                value={monthlyBrief}
                onChange={e => setMonthlyBrief(e.target.value)}
                placeholder="e.g. Summer launch month — emphasise outdoor dining, terrace reopening event on the 15th."
                style={{
                  width: '100%', minHeight: '72px', background: '#F5F2EB',
                  border: '1px solid #CEC8B5', borderRadius: '8px',
                  color: '#3C3C3C', fontSize: '13px', padding: '10px 12px',
                  resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button
                  onClick={saveMonthlyBrief}
                  disabled={briefSaving || !monthlyBrief.trim() || monthlyBrief === (calendar?.monthly_brief || '')}
                  style={{
                    padding: '6px 16px',
                    background: briefSaved ? '#E1DBC9' : '#E1DBC9',
                    border: `1px solid ${briefSaved ? '#2D453044' : '#CEC8B5'}`,
                    borderRadius: '8px', color: briefSaved ? '#2D4530' : '#5E4B3B',
                    fontSize: '12px', cursor: 'pointer',
                    opacity: briefSaving || !monthlyBrief.trim() || monthlyBrief === (calendar?.monthly_brief || '') ? 0.5 : 1,
                  }}
                >
                  {briefSaving ? 'Saving…' : briefSaved ? 'Saved ✓' : 'Save brief'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Calendar grid + side panel */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div style={{ display: 'grid', gridTemplateColumns: panelItem || (selectedDay && detailItems.length > 0) ? '1fr 360px' : '1fr', gap: '16px', alignItems: 'start' }}>

          <div>
            {/* Day headers */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px', marginBottom: '3px' }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                <div key={d} style={{ fontSize: '10px', color: '#6B7B84', textAlign: 'center', padding: '6px 0', letterSpacing: '1px' }}>{d}</div>
              ))}
            </div>

            {/* Status legend */}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '8px', paddingLeft: '2px' }}>
              {([
                { status: 'draft',              label: 'Draft' },
                { status: 'pending_generation', label: 'Queued' },
                { status: 'in_review',          label: 'In review' },
                { status: 'approved',           label: 'Approved' },
                { status: 'published',          label: 'Published' },
                { status: 'failed',             label: 'Failed' },
              ] as const).map(({ status, label }) => (
                <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: STATUS_COLORS[status] || '#6B7B84', flexShrink: 0 }} />
                  <span style={{ fontSize: '10px', color: '#CEC8B5' }}>{label}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px' }}>
              {cells.map((day, i) => {
                if (!day) return <div key={i} style={{ minHeight: '120px' }} />
                const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
                const isSelected = day === selectedDay
                const dayItems = itemsByDay[day] || []
                return (
                  <DroppableDayCell
                    key={i}
                    day={day}
                    isToday={isToday}
                    isSelected={isSelected}
                    dayItems={dayItems}
                    itemActions={itemActions}
                    onSelectDay={(d) => {
                      if (selectedDay === d) { setSelectedDay(null); setSelectedItem(null) }
                      else { setSelectedDay(d); setSelectedItem(null) }
                    }}
                    onSelectItem={(item) => { setSelectedItem(item); setSelectedDay(null) }}
                  />
                )
              })}
            </div>
          </div>

          {/* Side detail panel */}
          {(panelItem || (selectedDay && detailItems.length > 0)) && (
            <div style={{
              position: 'sticky', top: '20px',
              background: '#ffffff', border: '1px solid #CEC8B5',
              borderRadius: '12px', overflow: 'hidden',
              maxHeight: 'calc(100vh - 120px)', overflowY: 'auto',
            }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid #CEC8B5', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '12px', color: '#6B7B84' }}>
                  {panelItem
                    ? (panelItem.scheduled_at ? formatDate(panelItem.scheduled_at) : 'Content brief')
                    : `${firstDay.toLocaleDateString('en-US', { month: 'long' })} ${selectedDay}`
                  }
                </span>
                <button
                  onClick={() => { setSelectedItem(null); setSelectedDay(null) }}
                  style={{ background: 'none', border: 'none', color: '#6B7B84', fontSize: '16px', cursor: 'pointer', lineHeight: 1 }}
                >×</button>
              </div>

              {panelItem && (
                <ItemDetailPanel
                  item={panelItem}
                  clientId={clientId}
                  localAction={itemActions[panelItem.id] || 'idle'}
                  note={itemNotes[panelItem.id] || ''}
                  discardOpen={discardOpen}
                  setDiscardOpen={setDiscardOpen}
                  reviseOpen={reviseOpen}
                  setReviseOpen={setReviseOpen}
                  reviseNote={reviseNotes[panelItem.id] || ''}
                  onReviseNoteChange={v => setReviseNotes(prev => ({ ...prev, [panelItem.id]: v }))}
                  onNoteChange={v => setItemNotes(prev => ({ ...prev, [panelItem.id]: v }))}
                  onApprove={() => handleApproveItem(panelItem.id)}
                  onDiscard={() => handleDiscardItem(panelItem.id)}
                  onRevise={onReviseItemBrief ? () => handleReviseItemBrief(panelItem.id) : undefined}
                  year={year}
                  month={month}
                  isRescheduling={reschedulingIds.has(panelItem.id)}
                  onReschedule={(day) => handleRescheduleToDay(panelItem.id, day)}
                />
              )}

              {!panelItem && selectedDay && detailItems.length > 0 && (
                <div style={{ padding: '4px 0' }}>
                  {detailItems.map(item => (
                    <div
                      key={item.id}
                      onClick={() => { setSelectedItem(item); setSelectedDay(null) }}
                      style={{ padding: '12px 18px', borderBottom: '1px solid #E1DBC9', cursor: 'pointer' }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#E1DBC9')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '10px', padding: '2px 7px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
                          {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                        </span>
                        {item.pillar && (
                          <span style={{ fontSize: '10px', color: '#6B7B84', padding: '2px 7px', background: '#E1DBC9', borderRadius: '4px', border: '1px solid #ffffff' }}>{item.pillar}</span>
                        )}
                        <span style={{ fontSize: '10px', marginLeft: 'auto', color: STATUS_COLORS[item.status] || '#6B7B84', padding: '2px 7px', borderRadius: '4px', background: `${STATUS_COLORS[item.status] || '#6B7B84'}15` }}>
                          {(itemActions[item.id] === 'approved' ? 'approved brief' : itemActions[item.id] === 'discarded' ? 'discarded' : item.status).replace(/_/g, ' ')}
                        </span>
                      </div>
                      {item.title && (
                        <div style={{ fontSize: '13px', color: '#6B7B84', fontWeight: '500', marginBottom: '4px', lineHeight: '1.3' }}>{item.title}</div>
                      )}
                      {item.direction && (
                        <div style={{ fontSize: '12px', color: '#6B7B84', lineHeight: '1.5', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' as const }}>
                          {item.direction}
                        </div>
                      )}
                      <div style={{ fontSize: '11px', color: '#CEC8B5', marginTop: '6px' }}>Click for full brief →</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <DragOverlay dropAnimation={{ duration: 150, easing: 'ease' }}>
          {activeDragItem && overlayStyle ? (
            <div style={{
              padding: '4px 6px', borderRadius: '4px',
              borderLeft: `2px solid ${overlayStyle.leftColor}`,
              background: overlayStyle.bgColor,
              boxShadow: '0 8px 24px rgba(60,60,60,0.25)',
              cursor: 'grabbing', width: '160px',
            }}>
              <ChipContent item={activeDragItem} statusColor={overlayStyle.statusColor} effectiveStatus={overlayStyle.effectiveStatus} />
            </div>
          ) : null}
        </DragOverlay>
        </DndContext>

        {/* ── Draft review list ─────────────────────────────────────────────── */}
        {draftItems.length > 0 && !generationTriggered && (
          <div style={{ marginTop: '32px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#6B7B84' }}>
                CONTENT PIECES — REVIEW BRIEFS BEFORE GENERATING
              </div>
              {locallyActioned > 0 && (
                <div style={{ fontSize: '12px', color: '#2D4530' }}>
                  {locallyActioned} / {draftItems.length} approved
                </div>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {draftItems.map(item => (
                <DraftCard
                  key={item.id}
                  item={item}
                  clientId={clientId}
                  localAction={itemActions[item.id] || 'idle'}
                  note={itemNotes[item.id] || ''}
                  discardOpen={discardOpen}
                  setDiscardOpen={setDiscardOpen}
                  reviseOpen={reviseOpen}
                  setReviseOpen={setReviseOpen}
                  reviseNote={reviseNotes[item.id] || ''}
                  onReviseNoteChange={v => setReviseNotes(prev => ({ ...prev, [item.id]: v }))}
                  onNoteChange={v => setItemNotes(prev => ({ ...prev, [item.id]: v }))}
                  onApprove={() => handleApproveItem(item.id)}
                  onDiscard={() => handleDiscardItem(item.id)}
                  onRevise={onReviseItemBrief ? () => handleReviseItemBrief(item.id) : undefined}
                />
              ))}
            </div>

            {/* All approved message */}
            {allLocallyActioned && (
              <div style={{ marginTop: '20px', padding: '16px 20px', background: '#E1DBC9', border: '1px solid #2D453033', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '16px' }}>✓</span>
                <div>
                  <div style={{ fontSize: '13px', color: '#2D4530', marginBottom: '2px' }}>All items reviewed — starting content generation</div>
                  <div style={{ fontSize: '12px', color: '#6B7B84' }}>Items approved individually. n8n will pick them up shortly.</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Generating (in-flight) ───────────────────────────────────────── */}
        {inFlightItems.length > 0 && (
          <div style={{ marginTop: '32px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#6B7B84', marginBottom: '12px' }}>
              GENERATING — IN PROGRESS
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {inFlightItems.map(item => (
                <div key={item.id} style={{
                  display: 'flex', alignItems: 'center', gap: '14px',
                  padding: '14px 18px', background: '#E1DBC9',
                  border: '1px solid #6B7B8422', borderRadius: '10px',
                }}>
                  <div style={{
                    width: '8px', height: '8px', borderRadius: '50%',
                    background: '#6B7B84', flexShrink: 0,
                    animation: 'pulse 1.5s ease-in-out infinite',
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '10px', padding: '2px 7px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
                        {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                      </span>
                      {item.scheduled_at && <span style={{ fontSize: '10px', color: '#CEC8B5' }}>{formatShort(item.scheduled_at)}</span>}
                    </div>
                    {item.title && <div style={{ fontSize: '13px', color: '#6B7B84', fontWeight: '500' }}>{item.title}</div>}
                  </div>
                  <span style={{ fontSize: '11px', color: '#6B7B84', whiteSpace: 'nowrap' }}>Generating…</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Failed items ──────────────────────────────────────────────────── */}
        {failedItems.length > 0 && (
          <div style={{ marginTop: '24px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#9b3b2f', marginBottom: '12px' }}>
              FAILED — CLICK RETRY TO REGENERATE
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {failedItems.map(item => (
                <div key={item.id} style={{
                  display: 'flex', alignItems: 'center', gap: '14px',
                  padding: '14px 18px', background: '#E1DBC9',
                  border: '1px solid #9b3b2f22', borderRadius: '10px',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '10px', padding: '2px 7px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
                        {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                      </span>
                      {item.scheduled_at && <span style={{ fontSize: '10px', color: '#CEC8B5' }}>{formatShort(item.scheduled_at)}</span>}
                    </div>
                    {item.title && <div style={{ fontSize: '13px', color: '#9b3b2f', marginBottom: '2px' }}>{item.title}</div>}
                    <div style={{ fontSize: '11px', color: '#6B7B84' }}>Generation failed — click Retry to try again</div>
                  </div>
                  <button
                    onClick={() => handleApproveItem(item.id)}
                    disabled={itemActions[item.id] === 'approving'}
                    style={{
                      padding: '7px 14px', background: '#E1DBC9', border: '1px solid #9b3b2f44',
                      borderRadius: '7px', color: '#9b3b2f', fontSize: '12px',
                      cursor: 'pointer', whiteSpace: 'nowrap',
                      opacity: itemActions[item.id] === 'approving' ? 0.6 : 1,
                    }}
                  >
                    {itemActions[item.id] === 'approving' ? 'Retrying…' : '↺ Retry'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Generated content ─────────────────────────────────────────────── */}
        {generatedItems.length > 0 && (
          <div style={{ marginTop: '32px' }}>
            <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#6B7B84', marginBottom: '16px' }}>
              GENERATED CONTENT
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {generatedItems.map(item => {
                const sc = STATUS_COLORS[item.status] || '#6B7B84'
                const isApproved = item.status === 'approved'
                const isPublished = item.status === 'published'
                return (
                  <Link key={item.id} href={`/clients/${clientId}/content/${item.id}`} style={{ textDecoration: 'none' }}>
                    <div style={{
                      display: 'grid', gridTemplateColumns: '4px 1fr auto',
                      gap: '0', alignItems: 'stretch',
                      background: isApproved || isPublished ? '#E1DBC9' : '#F5F2EB',
                      border: `1px solid ${isApproved || isPublished ? '#2D453022' : '#E1DBC9'}`,
                      borderRadius: '10px', overflow: 'hidden',
                    }}>
                      {/* Status strip */}
                      <div style={{ background: sc, flexShrink: 0 }} />
                      {/* Content */}
                      <div style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '5px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '10px', padding: '2px 7px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
                            {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
                          </span>
                          {item.pillar && <span style={{ fontSize: '10px', color: '#6B7B84', padding: '2px 7px', background: '#E1DBC9', borderRadius: '4px', border: '1px solid #ffffff' }}>{item.pillar}</span>}
                          {item.scheduled_at && <span style={{ fontSize: '10px', color: '#CEC8B5' }}>{formatShort(item.scheduled_at)}</span>}
                        </div>
                        {item.title && (
                          <div style={{ fontSize: '13px', color: isApproved || isPublished ? '#2D4530' : '#6B7B84', fontWeight: '500', marginBottom: '3px' }}>
                            {item.title}
                          </div>
                        )}
                        {item.caption && !isApproved && !isPublished && (
                          <div style={{ fontSize: '11px', color: '#6B7B84', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical' as const }}>
                            {item.caption}
                          </div>
                        )}
                      </div>
                      {/* Status badge */}
                      <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center' }}>
                        <span style={{
                          fontSize: '10px', padding: '3px 9px', borderRadius: '4px', whiteSpace: 'nowrap',
                          background: `${sc}22`, color: sc, border: `1px solid ${sc}33`,
                        }}>
                          {STATUS_LABELS[item.status] || item.status.replace(/_/g, ' ')} →
                        </span>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Generating state ──────────────────────────────────────────────── */}
        {generationTriggered && generatedItems.length === 0 && (
          <div style={{ marginTop: '24px', padding: '20px 24px', background: '#E1DBC9', border: '1px solid #2D453033', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '13px', color: '#2D4530', marginBottom: '4px' }}>Content generation in progress</div>
              <div style={{ fontSize: '12px', color: '#6B7B84' }}>n8n is generating captions and images. Pieces will appear in the review queue as they finish (2 at a time, every 5 min).</div>
            </div>
            <Link href="/dashboard" style={{ padding: '7px 16px', background: '#E1DBC9', border: '1px solid #2D453033', borderRadius: '8px', color: '#2D4530', fontSize: '12px', textDecoration: 'none', whiteSpace: 'nowrap' }}>
              Review queue →
            </Link>
          </div>
        )}

        {/* ── Generate form — shown whenever no active calendar record exists ─ */}
        {/* Published items survive a reset and are shown above; this form       */}
        {/* appears so the operator can fill in the remaining slots.             */}
        {!calendar && !generatingCalendar && (
          <div style={{ marginTop: '32px', background: '#ffffff', border: '1px solid #CEC8B5', borderRadius: '12px', padding: '32px' }}>
            <div style={{ fontSize: '14px', color: '#6B7B84', marginBottom: '6px' }}>
              {generatedItems.length > 0
                ? `${generatedItems.length} published piece${generatedItems.length > 1 ? 's' : ''} kept — generate the remaining ${monthName} slots`
                : `No calendar generated yet for ${monthName}`}
            </div>
            <div style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '24px' }}>
              {generatedItems.length > 0
                ? 'Published items will be kept and factored in — Claude will fill the remaining slots without duplicating topics.'
                : 'Generate a full content plan with Claude — items arrive as drafts for you to review and approve.'}
            </div>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '11px', letterSpacing: '1.5px', color: '#CEC8B5', marginBottom: '8px' }}>MONTHLY BRIEF (optional)</div>
              <textarea
                value={generateBrief}
                onChange={e => setGenerateBrief(e.target.value)}
                placeholder="e.g. Focus on summer menu launch, include the terrace opening event on the 15th, less promotional tone this month."
                style={{
                  width: '100%', minHeight: '72px', background: '#F5F2EB',
                  border: '1px solid #CEC8B5', borderRadius: '8px',
                  color: '#3C3C3C', fontSize: '13px', padding: '10px 12px',
                  resize: 'vertical', lineHeight: '1.6', boxSizing: 'border-box',
                }}
              />
            </div>
            {generateError && (
              <div style={{ padding: '10px 14px', background: '#E1DBC9', border: '1px solid #9b3b2f33', borderRadius: '8px', marginBottom: '12px', fontSize: '13px', color: '#9b3b2f' }}>
                {generateError}
              </div>
            )}
            <button
              onClick={handleGenerateCalendar}
              style={{
                padding: '10px 24px', background: '#3C3C3C', color: '#F5F2EB',
                border: 'none', borderRadius: '8px', fontSize: '13px',
                fontWeight: '500', cursor: 'pointer',
              }}
            >
              ✦ {generatedItems.length > 0 ? `Fill remaining ${monthName} slots` : `Generate ${monthName} calendar`}
            </button>
          </div>
        )}

        {generatingCalendar && (
          <div style={{ marginTop: '32px', padding: '32px', background: '#E1DBC9', border: '1px solid #2D453033', borderRadius: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '13px', color: '#2D4530', marginBottom: '6px' }}>Generating content calendar…</div>
            <div style={{ fontSize: '12px', color: '#6B7B84' }}>Claude is planning {monthName} — this takes 20-40 seconds.</div>
          </div>
        )}

      </div>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function ItemDetailPanel({
  item, clientId, localAction, note,
  discardOpen, setDiscardOpen,
  reviseOpen, setReviseOpen,
  reviseNote, onReviseNoteChange,
  onNoteChange, onApprove, onDiscard, onRevise,
  year, month, isRescheduling, onReschedule,
}: {
  item: Item
  clientId: string
  localAction: ItemAction
  note: string
  discardOpen: string | null
  setDiscardOpen: (v: string | null) => void
  reviseOpen: string | null
  setReviseOpen: (v: string | null) => void
  reviseNote: string
  onReviseNoteChange: (v: string) => void
  onNoteChange: (v: string) => void
  onApprove: () => Promise<void>
  onDiscard: () => Promise<void>
  onRevise?: () => Promise<void>
  year: number
  month: number
  isRescheduling: boolean
  onReschedule: (day: number) => void
}) {
  const isDone = localAction === 'approved' || localAction === 'discarded'
  const canReschedule = !NON_DRAGGABLE_STATUSES.has(item.status)
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  return (
    <div style={{ padding: '16px 18px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
          {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
        </span>
        {item.pillar && (
          <span style={{ fontSize: '11px', color: '#6B7B84', padding: '3px 8px', background: '#E1DBC9', borderRadius: '4px', border: '1px solid #ffffff' }}>{item.pillar}</span>
        )}
        <span style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', marginLeft: 'auto', color: localAction === 'approved' ? '#2D4530' : localAction === 'discarded' ? '#6B7B84' : STATUS_COLORS[item.status] || '#6B7B84', background: `${localAction === 'approved' ? '#2D4530' : localAction === 'discarded' ? '#6B7B84' : STATUS_COLORS[item.status] || '#6B7B84'}15` }}>
          {localAction === 'approved' ? 'brief approved' : localAction === 'discarded' ? 'discarded' : item.status.replace(/_/g, ' ')}
        </span>
      </div>

      {item.scheduled_at && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <span style={{ fontSize: '11px', color: '#6B7B84' }}>{formatShort(item.scheduled_at)}</span>
          {canReschedule && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#CEC8B5', marginLeft: 'auto' }}>
              Reschedule:
              <select
                value={new Date(item.scheduled_at).getDate()}
                onChange={e => onReschedule(parseInt(e.target.value, 10))}
                disabled={isRescheduling}
                style={{
                  fontSize: '11px', padding: '3px 6px', borderRadius: '5px',
                  border: '1px solid #CEC8B5', background: '#F5F2EB', color: '#3C3C3C',
                  cursor: isRescheduling ? 'not-allowed' : 'pointer', opacity: isRescheduling ? 0.6 : 1,
                }}
              >
                {Array.from({ length: daysInMonth }, (_, idx) => idx + 1).map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {item.title && (
        <div style={{ fontSize: '16px', fontWeight: '500', color: '#3C3C3C', marginBottom: '12px', lineHeight: '1.4' }}>
          {item.title}
        </div>
      )}

      {item.direction && (
        <>
          <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#CEC8B5', marginBottom: '6px' }}>CREATIVE BRIEF</div>
          <div style={{ fontSize: '13px', color: '#6B7B84', lineHeight: '1.75', marginBottom: '14px' }}>{item.direction}</div>
        </>
      )}

      {item.rationale && (
        <div style={{ padding: '10px 12px', background: '#F5F2EB', borderRadius: '8px', border: '1px solid #CEC8B5', marginBottom: '16px' }}>
          <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#CEC8B5', marginBottom: '4px' }}>WHY THIS PIECE</div>
          <div style={{ fontSize: '12px', color: '#6B7B84', lineHeight: '1.65', fontStyle: 'italic' }}>{item.rationale}</div>
        </div>
      )}

      {item.caption && (
        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontSize: '10px', letterSpacing: '1.5px', color: '#CEC8B5', marginBottom: '6px' }}>CAPTION PREVIEW</div>
          <div style={{ fontSize: '12px', color: '#6B7B84', lineHeight: '1.6', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' as const }}>
            {item.caption}
          </div>
        </div>
      )}

      {!!item.brief_revision_count && item.brief_revision_count > 0 && (
        <div style={{ marginBottom: '10px', fontSize: '10px', color: '#5E4B3B', letterSpacing: '1px' }}>
          REVISED ×{item.brief_revision_count}
        </div>
      )}

      {!isDone && item.status === 'draft' && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={onApprove}
            disabled={localAction === 'approving'}
            style={{ flex: 1, minWidth: '120px', padding: '8px 12px', background: '#E1DBC9', border: '1px solid #2D453033', borderRadius: '8px', color: '#2D4530', fontSize: '12px', cursor: 'pointer', opacity: localAction === 'approving' ? 0.6 : 1 }}
          >
            {localAction === 'approving' ? 'Approving…' : 'Approve brief ✓'}
          </button>
          {onRevise && (
            <button
              onClick={() => setReviseOpen(reviseOpen === item.id ? null : item.id)}
              style={{ padding: '8px 12px', background: 'transparent', border: '1px solid #5E4B3B33', borderRadius: '8px', color: '#5E4B3B', fontSize: '12px', cursor: 'pointer' }}
            >
              💬 Revise
            </button>
          )}
          <button
            onClick={() => setDiscardOpen(discardOpen === item.id ? null : item.id)}
            style={{ padding: '8px 12px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}
          >
            Discard
          </button>
        </div>
      )}

      {reviseOpen === item.id && !isDone && onRevise && (
        <div style={{ background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '8px', padding: '12px', marginBottom: '12px' }}>
          <div style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '8px' }}>What should change in this brief?</div>
          <textarea
            value={reviseNote}
            onChange={e => onReviseNoteChange(e.target.value)}
            placeholder="e.g. Make it about Sunday family rituals instead of weeknight cooking. Less promotional, more storytelling."
            rows={3}
            style={{ width: '100%', background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#3C3C3C', fontSize: '12px', padding: '7px 10px', boxSizing: 'border-box', resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button onClick={() => setReviseOpen(null)} style={{ flex: 1, padding: '7px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
            <button
              onClick={onRevise}
              disabled={localAction === 'revising' || !reviseNote.trim()}
              style={{ flex: 1, padding: '7px', background: '#E1DBC9', border: '1px solid #5E4B3B33', borderRadius: '6px', color: '#5E4B3B', fontSize: '12px', cursor: 'pointer', opacity: !reviseNote.trim() ? 0.5 : 1 }}
            >
              {localAction === 'revising' ? 'Rewriting…' : 'Rewrite brief'}
            </button>
          </div>
        </div>
      )}

      {!isDone && item.status !== 'draft' && (
        <Link href={`/clients/${clientId}/content/${item.id}`} style={{ display: 'block', textAlign: 'center', padding: '8px 12px', background: '#E1DBC9', border: '1px solid #CEC8B5', borderRadius: '8px', color: '#5E4B3B', fontSize: '12px', textDecoration: 'none', marginBottom: '12px' }}>
          Open full review →
        </Link>
      )}

      {discardOpen === item.id && !isDone && (
        <div style={{ background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '8px', padding: '12px' }}>
          <div style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '8px' }}>Add a note (optional):</div>
          <input
            type="text"
            value={note}
            onChange={e => onNoteChange(e.target.value)}
            placeholder="Too promotional, wrong timing, etc."
            style={{ width: '100%', background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#3C3C3C', fontSize: '12px', padding: '7px 10px', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button onClick={() => setDiscardOpen(null)} style={{ flex: 1, padding: '7px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '6px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
            <button onClick={onDiscard} disabled={localAction === 'discarding'} style={{ flex: 1, padding: '7px', background: '#E1DBC9', border: '1px solid #9b3b2f33', borderRadius: '6px', color: '#9b3b2f', fontSize: '12px', cursor: 'pointer' }}>
              {localAction === 'discarding' ? 'Removing…' : 'Confirm discard'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function DraftCard({
  item, clientId, localAction, note,
  discardOpen, setDiscardOpen,
  reviseOpen, setReviseOpen,
  reviseNote, onReviseNoteChange,
  onNoteChange, onApprove, onDiscard, onRevise,
}: {
  item: Item
  clientId: string
  localAction: ItemAction
  note: string
  discardOpen: string | null
  setDiscardOpen: (v: string | null) => void
  reviseOpen: string | null
  setReviseOpen: (v: string | null) => void
  reviseNote: string
  onReviseNoteChange: (v: string) => void
  onNoteChange: (v: string) => void
  onApprove: () => Promise<void>
  onDiscard: () => Promise<void>
  onRevise?: () => Promise<void>
}) {
  const isApproved = localAction === 'approved'
  const isDiscarded = localAction === 'discarded'
  const isDone = isApproved || isDiscarded

  return (
    <div style={{
      background: isApproved ? '#E1DBC9' : isDiscarded ? '#F5F2EB' : '#F5F2EB',
      border: `1px solid ${isApproved ? '#2D453033' : isDiscarded ? '#ffffff' : '#CEC8B5'}`,
      borderRadius: '10px', padding: '18px 20px',
      opacity: isDone ? 0.65 : 1,
      transition: 'opacity 0.2s, border-color 0.2s',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '10px', color: '#6B7B84' }}>
              {item.scheduled_at ? formatShort(item.scheduled_at) : '—'}
            </span>
            <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '4px', background: `${PLATFORM_COLORS[item.platform] || '#6B7B84'}22`, color: PLATFORM_COLORS[item.platform] || '#6B7B84', border: `1px solid ${PLATFORM_COLORS[item.platform] || '#6B7B84'}33`, textTransform: 'capitalize' }}>
              {TYPE_ICONS[item.content_type] || '▪'} {item.content_type}
            </span>
            {item.pillar && (
              <span style={{ fontSize: '10px', color: '#6B7B84', padding: '2px 8px', background: '#E1DBC9', borderRadius: '4px', border: '1px solid #ffffff' }}>
                {item.pillar}
              </span>
            )}
            {isDone && (
              <span style={{ fontSize: '10px', marginLeft: 'auto', color: isApproved ? '#2D4530' : '#6B7B84', padding: '2px 8px', background: isApproved ? '#2D453015' : '#E1DBC9', borderRadius: '4px', border: `1px solid ${isApproved ? '#2D453033' : '#ffffff'}` }}>
                {isApproved ? '✓ Brief approved' : '✕ Discarded'}
              </span>
            )}
            {!isDone && item.status === 'pending_generation' && (
              <span style={{ fontSize: '10px', marginLeft: 'auto', color: '#6B7B84', padding: '2px 8px', background: '#6B7B8415', borderRadius: '4px', border: '1px solid #6B7B8433' }}>
                ⏳ Generation stuck
              </span>
            )}
          </div>

          {item.title && (
            <div style={{ fontSize: '14px', fontWeight: '500', color: isDone ? '#6B7B84' : '#3C3C3C', marginBottom: '8px', lineHeight: '1.4' }}>
              {item.title}
            </div>
          )}

          {item.direction && (
            <div style={{ fontSize: '13px', color: isDone ? '#CEC8B5' : '#6B7B84', lineHeight: '1.7', marginBottom: item.rationale ? '10px' : 0 }}>
              {item.direction}
            </div>
          )}

          {item.rationale && (
            <div style={{ fontSize: '12px', color: '#CEC8B5', lineHeight: '1.6', fontStyle: 'italic', paddingTop: '8px', borderTop: '1px solid #CEC8B5', marginTop: '4px' }}>
              {item.rationale}
            </div>
          )}
        </div>

        {/* Action column */}
        {!isDone && (
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '120px' }}>
            <button
              onClick={onApprove}
              disabled={localAction === 'approving'}
              style={{
                padding: '8px 14px',
                background: item.status === 'pending_generation' ? '#E1DBC9' : '#E1DBC9',
                border: `1px solid ${item.status === 'pending_generation' ? '#6B7B8433' : '#2D453033'}`,
                borderRadius: '7px',
                color: item.status === 'pending_generation' ? '#6B7B84' : '#2D4530',
                fontSize: '12px', cursor: 'pointer',
                opacity: localAction === 'approving' ? 0.6 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              {localAction === 'approving' ? 'Retrying…' : item.status === 'pending_generation' ? '↺ Retry' : 'Approve ✓'}
            </button>
            {onRevise && (
              <button
                onClick={() => setReviseOpen(reviseOpen === item.id ? null : item.id)}
                disabled={localAction === 'revising'}
                style={{ padding: '8px 14px', background: 'transparent', border: '1px solid #5E4B3B33', borderRadius: '7px', color: '#5E4B3B', fontSize: '12px', cursor: 'pointer' }}
              >
                💬 Revise
              </button>
            )}
            <button
              onClick={() => setDiscardOpen(discardOpen === item.id ? null : item.id)}
              style={{ padding: '8px 14px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}
            >
              Discard
            </button>
          </div>
        )}
      </div>

      {/* Revise note */}
      {reviseOpen === item.id && !isDone && onRevise && (
        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #CEC8B5' }}>
          <div style={{ fontSize: '12px', color: '#5E4B3B', marginBottom: '8px' }}>What should change in this brief? Claude rewrites it from your notes + brand DNA.</div>
          <textarea
            value={reviseNote}
            onChange={e => onReviseNoteChange(e.target.value)}
            placeholder="e.g. Make this about the family ritual angle, not the recipe steps. Mention the wood-fired oven."
            rows={3}
            style={{ width: '100%', background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '7px', color: '#3C3C3C', fontSize: '12px', padding: '8px 12px', resize: 'vertical', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
            <button onClick={() => setReviseOpen(null)} style={{ padding: '7px 12px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
            <button
              onClick={onRevise}
              disabled={localAction === 'revising' || !reviseNote.trim()}
              style={{ padding: '7px 14px', background: '#E1DBC9', border: '1px solid #5E4B3B33', borderRadius: '7px', color: '#5E4B3B', fontSize: '12px', cursor: 'pointer', opacity: !reviseNote.trim() ? 0.5 : 1 }}
            >
              {localAction === 'revising' ? 'Rewriting…' : 'Rewrite brief'}
            </button>
          </div>
        </div>
      )}

      {(item.brief_revision_count ?? 0) > 0 && (
        <div style={{ marginTop: '10px', fontSize: '10px', color: '#5E4B3B', letterSpacing: '1px' }}>
          REVISED ×{item.brief_revision_count}
        </div>
      )}

      {/* Discard note */}
      {discardOpen === item.id && !isDone && (
        <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #CEC8B5' }}>
          <div style={{ fontSize: '12px', color: '#6B7B84', marginBottom: '8px' }}>Optional note:</div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={note}
              onChange={e => onNoteChange(e.target.value)}
              placeholder="Wrong angle, too promotional, etc."
              style={{ flex: 1, background: '#F5F2EB', border: '1px solid #CEC8B5', borderRadius: '7px', color: '#3C3C3C', fontSize: '12px', padding: '8px 12px' }}
            />
            <button onClick={() => setDiscardOpen(null)} style={{ padding: '7px 12px', background: 'transparent', border: '1px solid #CEC8B5', borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
            <button onClick={onDiscard} disabled={localAction === 'discarding'} style={{ padding: '7px 14px', background: '#E1DBC9', border: '1px solid #9b3b2f33', borderRadius: '7px', color: '#9b3b2f', fontSize: '12px', cursor: 'pointer' }}>
              {localAction === 'discarding' ? 'Removing…' : 'Confirm'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
