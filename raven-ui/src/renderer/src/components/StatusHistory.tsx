import { useEffect, useRef, useState } from 'react'
import type { StatusHistoryEntry } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { OperationEventList } from './OperationEventList'
import {
  describeIngestionEvent,
  describeModelEvent,
  describeRetrievalEvent,
  modelEventDetail
} from './operationEventLabels'
import './status-history.css'

const statusLabels: Record<StatusHistoryEntry['status'], string> = {
  starting: 'Starting',
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled'
}

const startupLabels: Record<string, string> = {
  starting: 'Starting RAVEN',
  connected: 'Backend connected',
  unavailable: 'Backend unavailable'
}

const initialHistoryHeight = 220
const minimumHistoryHeight = 140
const sectionResizeStep = 16
const maximumHeight = (): number => Math.floor(window.innerHeight * 0.7)

export function StatusHistory({
  sidebarWidth,
  open,
  onOpenChange
}: {
  sidebarWidth: number
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const [previousOpen, setPreviousOpen] = useState(open)
  const [entries, setEntries] = useState(() => new Map<string, StatusHistoryEntry>())
  const [selectedId, setSelectedId] = useState<string>()
  const [loadError, setLoadError] = useState('')
  const [height, setHeight] = useState(initialHistoryHeight)
  const [heightLimit, setHeightLimit] = useState(maximumHeight)
  const trigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ pointerId: number; y: number; height: number } | null>(null)

  useEffect(() => {
    const updateHeightLimit = (): void => setHeightLimit(maximumHeight())
    window.addEventListener('resize', updateHeightLimit)
    return () => window.removeEventListener('resize', updateHeightLimit)
  }, [])

  const panelHeight = Math.min(height, heightLimit)
  function resize(next: number): void {
    setHeight(Math.max(minimumHistoryHeight, Math.min(heightLimit, next)))
  }

  useEffect(() => {
    let current = true
    const unsubscribe = window.api.onStatusHistory((entry) => {
      setEntries((previous) => new Map(previous).set(entry.id, entry))
    })
    void window.api.getStatusHistory().then(
      (snapshot) => {
        if (current) {
          setEntries(
            (previous) =>
              new Map([...snapshot.map((entry) => [entry.id, entry] as const), ...previous])
          )
        }
      },
      (error) => {
        if (current) setLoadError(errorMessage(error))
      }
    )
    return () => {
      current = false
      unsubscribe()
    }
  }, [])

  const newestFirst = [...entries.values()]
    .reverse()
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt))
  const selected = entries.get(selectedId ?? '') ?? newestFirst[0]
  const selectedEntryId = selected ? String(selected.id) : undefined
  if (open !== previousOpen) {
    setPreviousOpen(open)
    if (open && selectedEntryId) setSelectedId(selectedEntryId)
  }
  const describe =
    selected?.kind === 'models'
      ? describeModelEvent
      : selected?.kind === 'ingestion'
        ? describeIngestionEvent
        : selected?.kind === 'retrieval' ||
            selected?.kind === 'reconstruction' ||
            selected?.kind === 'activity' ||
            selected?.kind === 'agent'
          ? describeRetrievalEvent
          : ({ type }: { type: string }) => startupLabels[type] ?? type

  return (
    <div
      className="status-bar__history"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          onOpenChange(false)
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        className="status-bar__history-button"
        type="button"
        aria-expanded={open}
        aria-controls="status-history-panel"
        onClick={() => onOpenChange(!open)}
      >
        Status history
      </button>
      {open && (
        <section
          id="status-history-panel"
          className="status-history"
          style={{ height: panelHeight, gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }}
          aria-label="Status history"
        >
          <div
            className="status-history__resize"
            role="separator"
            aria-label="Resize status history"
            aria-orientation="horizontal"
            aria-controls="status-history-panel"
            aria-valuemin={minimumHistoryHeight}
            aria-valuemax={heightLimit}
            aria-valuenow={panelHeight}
            tabIndex={0}
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary) return
              event.preventDefault()
              drag.current = { pointerId: event.pointerId, y: event.clientY, height: panelHeight }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              const start = drag.current
              if (start?.pointerId === event.pointerId)
                resize(start.height + start.y - event.clientY)
            }}
            onLostPointerCapture={(event) => {
              if (drag.current?.pointerId === event.pointerId) drag.current = null
            }}
            onKeyDown={(event) => {
              const heights: Record<string, number> = {
                ArrowUp: panelHeight + sectionResizeStep,
                ArrowDown: panelHeight - sectionResizeStep,
                Home: minimumHistoryHeight,
                End: heightLimit
              }
              const next = heights[event.key]
              if (next === undefined) return
              event.preventDefault()
              resize(next)
            }}
          />
          <nav className="status-history__operations" aria-label="Operations">
            {newestFirst.map((entry) => {
              const label = entry.kind === 'ingestion' ? `Ingestion - ${entry.label}` : entry.label
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-current={entry.id === selected?.id ? 'true' : undefined}
                  onClick={() => setSelectedId(entry.id)}
                >
                  <span data-tooltip={label}>{label}</span>
                  <small>
                    {statusLabels[entry.status]}
                    {entry.knowledge && ` · ${entry.knowledge}`}
                  </small>
                </button>
              )
            })}
          </nav>
          <div className="status-history__details" key={selected?.id} tabIndex={0}>
            {loadError && <p role="alert">{loadError}</p>}
            {selected ? (
              <>
                <h2>{selected.label}</h2>
                <p className="status-history__summary">
                  {statusLabels[selected.status]} ·{' '}
                  <time dateTime={selected.startedAt}>
                    {new Date(selected.startedAt).toLocaleString()}
                  </time>
                </p>
                {selected.error && <p role="alert">{selected.error}</p>}
                {selected.eventsUnavailable && <p>RAVEN’s event stream is unavailable.</p>}
                <OperationEventList
                  events={selected.events}
                  describe={describe}
                  detail={selected.kind === 'models' ? modelEventDetail : undefined}
                />
              </>
            ) : (
              <p>No status history yet.</p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
