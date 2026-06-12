'use client'

/**
 * Dashboard review-queue Kanban. Mirrors the drag-and-drop architecture of
 * CalendarShell (DndContext + Pointer/Touch/Keyboard sensors, DragOverlay,
 * optimistic update with compare-and-revert) but operates on pipeline
 * *status* transitions instead of calendar dates.
 *
 * Every drag-driven transition has an equivalent labeled button — buttons
 * are the primary accessible/mobile path, drag is the power-user shortcut.
 * The "Generating" column has no actions: it resolves on the next dashboard
 * revalidation (same as the pre-Kanban refresh behavior), visualized here
 * via a pulsing status badge plus a manual Refresh button.
 */

import { useEffect, useState } from 'react'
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
import { PLATFORM_COLORS } from '@/lib/constants'
import type { MoveAction, MoveItemResult } from './actions'

export type ColumnId =
  | 'attention'
  | 'briefs'
  | 'generating'
  | 'in_review'
  | 'client_review'
  | 'approved'
  | 'discarded'

export type KanbanItem = {
  id: string
  client_id: string
  client_name: string
  platform: string
  content_type: string
  status: string
  title?: string | null
  direction?: string | null
  caption?: string | null
  image_url?: string | null
  pillar?: string | null
  scheduled_at?: string | null
  updated_at?: string | null
  created_at?: string | null
  brief_revision_count?: number | null
  href: string
}

export type KanbanColumns = Record<ColumnId, KanbanItem[]>

const TYPE_ICONS: Record<string, string> = {
  post: '▪', carousel: '⊞', reel: '▶', story: '◎', video: '▶', article: '≡',
}

const STATUS_LABELS: Record<string, string> = {
  pending_generation: 'Queued', generating: 'Generating', clips_ready: 'Clips ready', assembling: 'Assembling',
}

const COLUMN_DEFS: { id: ColumnId; label: string; hint: string; empty: string; accent?: string }[] = [
  { id: 'attention', label: '⚠ Attention', hint: 'Failed or stuck — retry or discard.', empty: 'Nothing needs attention.', accent: '#9b3b2f' },
  { id: 'briefs', label: '① Briefs', hint: 'Approve to generate, revise, or discard.', empty: 'No briefs in the queue.' },
  { id: 'generating', label: '⟳ Generating', hint: 'In progress — resolves on refresh.', empty: 'Nothing generating.' },
  { id: 'in_review', label: '② In Review', hint: 'Approve & schedule, or send to client.', empty: 'Nothing waiting on your review.' },
  { id: 'client_review', label: '③ Client Review', hint: 'Read-only — the client decides next.', empty: 'Nothing with the client.' },
  { id: 'approved', label: '✓ Approved', hint: 'Scheduled for publishing.', empty: 'Nothing approved yet.' },
  { id: 'discarded', label: '✕ Discarded', hint: 'Recently discarded.', empty: 'Nothing discarded recently.' },
]

const NON_DRAGGABLE_COLUMNS = new Set<ColumnId>(['generating', 'client_review', 'approved', 'discarded'])

// Drag source column -> target column -> resulting action.
const VALID_MOVES: Partial<Record<ColumnId, Partial<Record<ColumnId, MoveAction>>>> = {
  attention: { generating: 'retry', discarded: 'discard' },
  briefs: { generating: 'approve-brief', discarded: 'discard' },
  in_review: { approved: 'finalize', client_review: 'forward-to-client', discarded: 'discard' },
}

// What every action does to an item's column + status, for optimistic moves.
const ACTION_RESULT: Record<MoveAction, { column: ColumnId; status: string }> = {
  'approve-brief': { column: 'generating', status: 'pending_generation' },
  retry: { column: 'generating', status: 'pending_generation' },
  discard: { column: 'discarded', status: 'discarded' },
  'forward-to-client': { column: 'client_review', status: 'client_review' },
  finalize: { column: 'approved', status: 'approved' },
  'revise-brief': { column: 'briefs', status: 'draft' },
}

const COLUMN_ACTIONS: Record<ColumnId, { action: MoveAction; label: string; variant: 'green' | 'blue' | 'amber' | 'red' }[]> = {
  attention: [
    { action: 'retry', label: '↻ Retry generation', variant: 'green' },
    { action: 'discard', label: '✕ Discard', variant: 'red' },
  ],
  briefs: [
    { action: 'approve-brief', label: '✓ Approve & generate', variant: 'green' },
    { action: 'revise-brief', label: '💬 Revise', variant: 'amber' },
    { action: 'discard', label: '✕ Discard', variant: 'red' },
  ],
  generating: [],
  in_review: [
    { action: 'finalize', label: '✓ Approve & schedule', variant: 'green' },
    { action: 'forward-to-client', label: '→ Send to client', variant: 'blue' },
    { action: 'discard', label: '✕ Discard', variant: 'red' },
  ],
  client_review: [],
  approved: [],
  discarded: [],
}

function timeAgo(dateStr?: string | null): string {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function cardTitle(item: KanbanItem): string {
  return item.title || item.caption || item.direction?.slice(0, 40) || 'item'
}

function badgeStyle(color: string): React.CSSProperties {
  return {
    padding: '1px 6px', borderRadius: '3px', fontSize: '10px',
    background: `${color}22`, color, border: `1px solid ${color}44`,
    textTransform: 'capitalize',
  }
}

function actionBtnStyle(variant: 'green' | 'blue' | 'amber' | 'red', disabled: boolean): React.CSSProperties {
  const colors: Record<string, string> = { green: '#2D4530', blue: '#6B7B84', amber: '#5E4B3B', red: '#9b3b2f' }
  return {
    width: '100%',
    padding: '4px 10px',
    background: 'var(--skapa-linen)',
    border: `1px solid ${variant === 'red' ? '#9b3b2f' : 'var(--skapa-border)'}`,
    borderRadius: '5px',
    color: colors[variant],
    fontSize: '11px',
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? 0.5 : 1,
    whiteSpace: 'nowrap',
  }
}

function CardChrome({ item }: { item: KanbanItem }) {
  const platformColor = PLATFORM_COLORS[item.platform] || '#6B7B84'
  return (
    <>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
        <span style={{ fontSize: '11px', color: '#6B7B84', textTransform: 'capitalize' }}>{item.client_name}</span>
        <span style={badgeStyle(platformColor)}>{item.platform}</span>
        <span style={badgeStyle('#6B7B84')}>{TYPE_ICONS[item.content_type] || '▪'} {item.content_type}</span>
        {item.pillar && <span style={badgeStyle('#5E4B3B')}>{item.pillar}</span>}
        {!!item.brief_revision_count && item.brief_revision_count > 0 && (
          <span style={badgeStyle('#5E4B3B')}>revised ×{item.brief_revision_count}</span>
        )}
        {item.status === 'failed' && <span style={badgeStyle('#9b3b2f')}>failed</span>}
        {STATUS_LABELS[item.status] && (
          <span style={{ ...badgeStyle('#6B7B84'), display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span className="kanban-pulse-dot" style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#6B7B84', display: 'inline-block' }} />
            {STATUS_LABELS[item.status]}
          </span>
        )}
      </div>
      {item.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image_url} alt="" style={{ width: '100%', height: '72px', objectFit: 'cover', borderRadius: '4px', marginBottom: '6px' }} />
      )}
      <div style={{ fontSize: '13px', color: 'var(--skapa-fg)', marginBottom: '4px' }}>
        {item.title || item.caption || '(untitled)'}
      </div>
      {item.direction && (
        <div style={{
          fontSize: '11px', color: 'var(--skapa-bark)', marginBottom: '4px',
          overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const,
        }}>
          {item.direction}
        </div>
      )}
      <div style={{ fontSize: '10px', color: '#6B7B84' }}>
        {item.scheduled_at
          ? new Date(item.scheduled_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
          : timeAgo(item.updated_at || item.created_at)}
      </div>
    </>
  )
}

function ActionRow({ item, column, busy, onAction }: {
  item: KanbanItem
  column: ColumnId
  busy: boolean
  onAction: (action: MoveAction) => void
}) {
  const actions = COLUMN_ACTIONS[column]
  if (actions.length === 0 && !item.href) return null
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}
      onPointerDown={e => e.stopPropagation()}
    >
      {actions.map(a => (
        <button
          key={a.action}
          type="button"
          disabled={busy}
          style={actionBtnStyle(a.variant, busy)}
          onClick={() => onAction(a.action)}
        >
          {busy ? '…' : a.label}
        </button>
      ))}
      {item.href && (
        <a
          href={item.href}
          style={{ ...actionBtnStyle('blue', false), textDecoration: 'none', textAlign: 'center', display: 'block' }}
        >
          ↗ Open
        </a>
      )}
    </div>
  )
}

function DraggableCard({ item, column, busy, onAction }: {
  item: KanbanItem
  column: ColumnId
  busy: boolean
  onAction: (action: MoveAction) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: item.id, disabled: busy })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...(busy ? {} : listeners)}
      style={{
        background: '#fff', border: '1px solid var(--skapa-linen)', borderRadius: '8px',
        padding: '10px', cursor: busy ? 'default' : 'grab', touchAction: 'none',
        opacity: isDragging ? 0.3 : busy ? 0.6 : 1,
      }}
    >
      <CardChrome item={item} />
      <ActionRow item={item} column={column} busy={busy} onAction={onAction} />
    </div>
  )
}

function StaticCard({ item, column, busy, onAction }: {
  item: KanbanItem
  column: ColumnId
  busy: boolean
  onAction: (action: MoveAction) => void
}) {
  return (
    <div style={{
      background: '#fff', border: '1px solid var(--skapa-linen)', borderRadius: '8px',
      padding: '10px', opacity: busy ? 0.6 : 1,
    }}>
      <CardChrome item={item} />
      <ActionRow item={item} column={column} busy={busy} onAction={onAction} />
    </div>
  )
}

function DroppableColumn({ id, label, hint, empty, accent, count, children }: {
  id: ColumnId
  label: string
  hint: string
  empty: string
  accent?: string
  count: number
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{
        display: 'flex', flexDirection: 'column', flex: '0 0 280px', minWidth: '280px',
        background: 'var(--skapa-bg)',
        border: `1px solid ${isOver ? (accent || '#5E4B3B') : 'var(--skapa-border)'}`,
        borderRadius: '12px', padding: '14px', maxHeight: '72vh',
        transition: 'border-color 0.15s ease',
      }}
    >
      <div style={{ marginBottom: '10px', flexShrink: 0 }}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: accent || '#6B7B84', textTransform: 'uppercase' }}>
          {label} {count > 0 ? `(${count})` : ''}
        </div>
        <div style={{ fontSize: '10px', color: '#6B7B84', marginTop: '4px' }}>{hint}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', flex: 1, minHeight: '40px' }}>
        {count === 0 && <p style={{ color: '#6B7B84', fontSize: '12px' }}>{empty}</p>}
        {children}
      </div>
    </div>
  )
}

function ReviseDropZone({ active, isOver, setNodeRef }: { active: boolean; isOver: boolean; setNodeRef: (el: HTMLElement | null) => void }) {
  return (
    <div
      ref={setNodeRef}
      style={{
        height: active ? '44px' : '0px',
        marginBottom: active ? '10px' : '0px',
        overflow: 'hidden',
        borderRadius: '8px',
        border: active ? `2px dashed ${isOver ? '#5E4B3B' : 'var(--skapa-border)'}` : 'none',
        background: isOver ? 'var(--skapa-linen)' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '12px', color: '#5E4B3B',
        transition: 'height 0.15s ease, margin 0.15s ease',
      }}
    >
      {active && '💬 Drop here to add revision notes and rewrite this brief'}
    </div>
  )
}

function ReviseModal({ item, submitting, onCancel, onSubmit }: {
  item: KanbanItem
  submitting: boolean
  onCancel: () => void
  onSubmit: (notes: string) => void
}) {
  const [notes, setNotes] = useState('')
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
      }}
      onClick={onCancel}
    >
      <div
        style={{ background: '#fff', borderRadius: '12px', padding: '20px', width: '420px', maxWidth: '100%' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase', marginBottom: '8px' }}>
          Revise brief
        </div>
        <div style={{ fontSize: '13px', color: 'var(--skapa-fg)', marginBottom: '12px' }}>{cardTitle(item)}</div>
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder="What should change? (e.g. focus more on X, drop the offer mention, more casual tone…)"
          rows={4}
          autoFocus
          style={{
            width: '100%', background: 'var(--skapa-bg)', color: 'var(--skapa-fg)',
            border: '1px solid var(--skapa-border)', borderRadius: '6px', padding: '8px',
            fontSize: '12px', resize: 'vertical', boxSizing: 'border-box',
          }}
        />
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px' }}>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            style={{ padding: '7px 14px', background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: '7px', color: '#6B7B84', fontSize: '12px', cursor: 'pointer' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSubmit(notes)}
            disabled={submitting || notes.trim().length < 3}
            style={{
              padding: '7px 14px', background: 'var(--skapa-linen)', border: '1px solid var(--skapa-border)',
              borderRadius: '7px', color: '#5E4B3B', fontSize: '12px',
              cursor: submitting || notes.trim().length < 3 ? 'default' : 'pointer',
              opacity: submitting || notes.trim().length < 3 ? 0.5 : 1,
            }}
          >
            {submitting ? 'Rewriting…' : 'Rewrite brief'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function DashboardKanban({ columns, moveItem }: {
  columns: KanbanColumns
  moveItem: (itemId: string, action: MoveAction, notes?: string) => Promise<MoveItemResult>
}) {
  const router = useRouter()
  const [localColumns, setLocalColumns] = useState<KanbanColumns>(columns)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [boardError, setBoardError] = useState<string | null>(null)
  const [reviseTarget, setReviseTarget] = useState<KanbanItem | null>(null)
  const [revising, setRevising] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => { setLocalColumns(columns) }, [columns])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const reviseDrop = useDroppable({ id: 'revise-zone' })

  function findItem(id: string): { item: KanbanItem; column: ColumnId } | null {
    for (const col of COLUMN_DEFS) {
      const item = localColumns[col.id]?.find(i => i.id === id)
      if (item) return { item, column: col.id }
    }
    return null
  }

  async function commitMove(item: KanbanItem, from: ColumnId, action: MoveAction, notes?: string) {
    const target = ACTION_RESULT[action]
    const movedItem: KanbanItem = { ...item, status: target.status }

    setLocalColumns(prev => {
      const next: KanbanColumns = { ...prev }
      next[from] = next[from].filter(i => i.id !== item.id)
      next[target.column] = [movedItem, ...next[target.column]]
      return next
    })
    setBusyIds(prev => new Set(prev).add(item.id))
    setBoardError(null)

    const result = await moveItem(item.id, action, notes)

    setBusyIds(prev => {
      const next = new Set(prev)
      next.delete(item.id)
      return next
    })

    if (!result.ok) {
      setLocalColumns(prev => {
        // Only revert if the optimistic copy is still sitting untouched in
        // the target column — avoids clobbering a newer concurrent move.
        if (!prev[target.column].some(i => i.id === item.id)) return prev
        const next: KanbanColumns = { ...prev }
        next[target.column] = next[target.column].filter(i => i.id !== item.id)
        next[from] = [item, ...next[from]]
        return next
      })
      setBoardError(`Couldn't move "${cardTitle(item)}" — ${result.error || 'unknown error'}`)
      return
    }

    if (action === 'revise-brief' && result.item) {
      setLocalColumns(prev => {
        const next: KanbanColumns = { ...prev }
        next[target.column] = next[target.column].map(i => i.id === item.id ? { ...i, ...result.item, id: i.id } : i)
        return next
      })
    }
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveDragId(String(event.active.id))
  }

  async function handleDragEnd(event: DragEndEvent) {
    const activeId = activeDragId
    setActiveDragId(null)
    const { over } = event
    if (!over || !activeId) return

    const found = findItem(activeId)
    if (!found) return
    const { item, column: sourceColumn } = found
    if (busyIds.has(item.id)) return

    const overId = String(over.id)
    if (overId === 'revise-zone') {
      if (sourceColumn === 'briefs') setReviseTarget(item)
      return
    }

    const action = VALID_MOVES[sourceColumn]?.[overId as ColumnId]
    if (!action) return
    await commitMove(item, sourceColumn, action)
  }

  async function handleAction(item: KanbanItem, column: ColumnId, action: MoveAction) {
    if (busyIds.has(item.id)) return
    if (action === 'revise-brief') {
      setReviseTarget(item)
      return
    }
    await commitMove(item, column, action)
  }

  async function submitRevise(notes: string) {
    if (!reviseTarget) return
    setRevising(true)
    await commitMove(reviseTarget, 'briefs', 'revise-brief', notes)
    setRevising(false)
    setReviseTarget(null)
  }

  function handleRefresh() {
    setRefreshing(true)
    router.refresh()
    setTimeout(() => setRefreshing(false), 1000)
  }

  const active = activeDragId ? findItem(activeDragId) : null
  const reviseZoneActive = active?.column === 'briefs'

  return (
    <div style={{ marginBottom: '24px' }}>
      <style>{`
        @keyframes kanban-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
        .kanban-pulse-dot { animation: kanban-pulse 1.6s ease-in-out infinite; }
      `}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '11px', letterSpacing: '2px', color: '#6B7B84', textTransform: 'uppercase' }}>
          Review pipeline
          <div style={{ fontSize: '10px', color: '#6B7B84', marginTop: '4px', letterSpacing: 'normal', textTransform: 'none' }}>
            Drag cards between columns, or use the buttons — both save instantly.
          </div>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          style={{
            padding: '6px 12px', background: '#fff', border: '1px solid var(--skapa-border)',
            borderRadius: '7px', color: '#6B7B84', fontSize: '11px',
            cursor: refreshing ? 'default' : 'pointer', opacity: refreshing ? 0.6 : 1,
          }}
        >
          {refreshing ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {boardError && (
        <div style={{
          marginBottom: '10px', padding: '10px 14px', borderRadius: '8px',
          background: 'var(--skapa-linen)', border: '1px solid #9b3b2f', color: '#9b3b2f',
          fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px',
        }}>
          <span>{boardError}</span>
          <button
            type="button"
            onClick={() => setBoardError(null)}
            style={{ background: 'none', border: 'none', color: '#9b3b2f', cursor: 'pointer', fontSize: '12px', flexShrink: 0 }}
          >
            ✕
          </button>
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <ReviseDropZone active={reviseZoneActive} isOver={reviseDrop.isOver} setNodeRef={reviseDrop.setNodeRef} />

        <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '8px' }}>
          {COLUMN_DEFS.map(col => {
            const items = localColumns[col.id] || []
            const nonDraggable = NON_DRAGGABLE_COLUMNS.has(col.id)
            return (
              <DroppableColumn key={col.id} id={col.id} label={col.label} hint={col.hint} empty={col.empty} accent={col.accent} count={items.length}>
                {items.map(item => (
                  nonDraggable ? (
                    <StaticCard key={item.id} item={item} column={col.id} busy={busyIds.has(item.id)} onAction={a => handleAction(item, col.id, a)} />
                  ) : (
                    <DraggableCard key={item.id} item={item} column={col.id} busy={busyIds.has(item.id)} onAction={a => handleAction(item, col.id, a)} />
                  )
                ))}
              </DroppableColumn>
            )
          })}
        </div>

        <DragOverlay dropAnimation={{ duration: 150, easing: 'ease' }}>
          {active ? (
            <div style={{ background: '#fff', border: '1px solid var(--skapa-border)', borderRadius: '8px', padding: '10px', width: '256px', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
              <CardChrome item={active.item} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {reviseTarget && (
        <ReviseModal item={reviseTarget} submitting={revising} onCancel={() => setReviseTarget(null)} onSubmit={submitRevise} />
      )}
    </div>
  )
}
