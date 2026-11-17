import type { OperationEvent } from '../../../shared/backend'

export function OperationEventList({
  events,
  describe,
  detail
}: {
  events: OperationEvent[]
  describe: (event: OperationEvent) => string
  detail?: (event: OperationEvent) => string
}): React.JSX.Element {
  if (!events.length) return <p>No events received yet.</p>

  return (
    <ol className="operation-event-list">
      {events.map((event) => {
        const description = detail?.(event)
        return (
          <li key={event.id}>
            <time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleTimeString()}</time>
            <span>
              {describe(event)}
              {description && <small>{description}</small>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
