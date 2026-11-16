import { taskIsActive, type OperationEvent, type QuickAccessTask } from '../../../shared/backend'
import './task-progress.css'

export function TaskProgress({
  task,
  label,
  startingLabel,
  percentage,
  describe,
  detail
}: {
  task: QuickAccessTask
  label: string
  startingLabel: string
  percentage: number
  describe: (event: OperationEvent) => string
  detail?: (event: OperationEvent) => string
}): React.JSX.Element {
  const latest = task.events?.findLast(({ type }) => !type.startsWith('operation.task.'))
  const outcome = /^operation\.(completed|failed|cancelled)$/.exec(latest?.type ?? '')?.[1]
  const state = outcome ?? task.status
  const showProgress = taskIsActive(task) && !outcome
  const status =
    state === 'failed' || state === 'cancelled'
      ? `${label} ${state}`
      : task.cancelling
        ? 'Cancelling…'
        : latest
          ? describe(latest)
          : state === 'queued'
            ? `${label} queued`
            : startingLabel

  return (
    <section className="task-progress" aria-label={`${label} status`}>
      {state !== 'completed' && (
        <div className="task-progress__label">
          <span role="status">{status}</span>
          {showProgress && <span>{percentage}%</span>}
        </div>
      )}
      {showProgress && (
        <progress
          value={percentage}
          max={100}
          aria-label={`Estimated ${label.toLowerCase()} progress`}
        />
      )}
      {task.eventsUnavailable && <p role="status">RAVEN’s event stream is unavailable.</p>}
      {task.statusError && (
        <p role="status">Status check failed. Retrying… {task.statusError}</p>
      )}
      <details>
        <summary>Status history</summary>
        {task.events?.length ? (
          <ol>
            {task.events.map((event) => {
              const description = detail?.(event)
              return (
                <li key={event.id}>
                  <time dateTime={event.timestamp}>
                    {new Date(event.timestamp).toLocaleTimeString()}
                  </time>
                  <span>
                    {describe(event)}
                    {description && <small>{description}</small>}
                  </span>
                </li>
              )
            })}
          </ol>
        ) : (
          <p>No events received yet.</p>
        )}
      </details>
    </section>
  )
}
