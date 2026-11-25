import { useId, useRef, useState } from 'react'
import { SearchHighlight } from './SearchHighlight'
import { formatResourceDate } from './resourceDate'

type MetadataProps = {
  timestamp?: string
  sequence?: number
  turnId?: string | null
  fields?: Record<string, unknown>
}

export function ActivityMetadata({
  timestamp,
  sequence,
  turnId,
  fields = {}
}: MetadataProps): React.JSX.Element {
  return (
    <div className="activity-card__metadata">
      <div className="activity-card__meta">
        {timestamp && (
          <time dateTime={timestamp}>
            <SearchHighlight text={formatResourceDate(timestamp)} field="date" />
          </time>
        )}
        {sequence !== undefined && (
          <span>
            <SearchHighlight text={`#${sequence}`} field="number" />
          </span>
        )}
        {turnId && <span>Used in an agent turn</span>}
      </div>
      {Object.keys(fields).length > 0 && (
        <dl className="activity-details">
          {Object.entries(fields).map(([key, value]) => (
            <div key={key}>
              <dt>
                <SearchHighlight text={key.replaceAll('_', ' ')} />
              </dt>
              <dd>
                <SearchHighlight
                  text={typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function ActivityStatusDetails({
  label,
  status,
  ...metadata
}: MetadataProps & { label: string; status?: string }): React.JSX.Element {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        ref={button}
        type="button"
        className="activity-card__status activity-card__status-trigger"
        data-status={status}
        popoverTarget={id}
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Activity details: ${label}`}
        data-tooltip="Activity details"
      >
        {label}
      </button>
      <div
        id={id}
        ref={popup}
        popover="auto"
        className="resource-popup activity-card__details-popup"
        onToggle={(event) => {
          const opened = event.newState === 'open'
          setOpen(opened)
          if (!opened || !button.current || !popup.current) return
          const rect = button.current.getBoundingClientRect()
          const menu = popup.current
          menu.style.width = `${Math.min(360, window.innerWidth - 24)}px`
          menu.style.maxHeight = `${Math.min(360, window.innerHeight - 24)}px`
          const size = menu.getBoundingClientRect()
          menu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - size.width - 12))}px`
          menu.style.top = `${rect.bottom + size.height + 8 < window.innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - size.height - 6)}px`
        }}
      >
        <ActivityMetadata {...metadata} />
      </div>
    </>
  )
}
