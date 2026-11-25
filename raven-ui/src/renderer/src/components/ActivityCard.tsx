import { useId, useRef, useState, type FormEvent } from 'react'
import {
  activityTools,
  validateActivityInput,
  type ActivityInput,
  type ActivityRecord,
  type ActivityRun
} from '../../../shared/activities'
import { taskIsActive } from '../../../shared/backend'
import { activityInputFromRecord, activitySummary } from '../workspace/activity-content'
import { errorMessage } from '../backend/errorMessage'
import { ActivityToolFields } from './ActivityToolFields'
import { ActivityOutput } from './ActivityOutput'
import { ActivityRemoveButton } from './ActivityRemoveButton'
import { ActivityLockButton } from './ActivityLockButton'
import { ActivityCardHeader } from './ActivityCardHeader'
import { ActivityRunButton } from './ActivityRunButton'
import { TaskProgress } from './TaskProgress'
import { describeRetrievalEvent } from './operationEventLabels'
import { formatResourceDate } from './resourceDate'
import { SearchHighlight } from './SearchHighlight'

export function ActivityDraftCard({
  hideRemove = false,
  id,
  initial,
  connected,
  busy,
  onRun,
  onRemove,
  locked,
  onToggleLock
}: {
  hideRemove?: boolean
  id: string
  initial: ActivityInput
  connected: boolean
  busy: boolean
  onRun: (id: string, input: ActivityInput) => Promise<void>
  onRemove: () => void
  locked: boolean
  onToggleLock: () => void
}): React.JSX.Element {
  const [fields, setFields] = useState(initial.fields)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const bodyId = useId()
  const form = useRef<HTMLFormElement>(null)
  function runTool(): void {
    if (!expanded) {
      setExpanded(true)
      requestAnimationFrame(() => form.current?.requestSubmit())
    } else form.current?.requestSubmit()
  }
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting || busy || !connected) return
    setError('')
    setSubmitting(true)
    try {
      const source =
        initial.kind === 'reconstruction' && typeof fields.sections_json === 'string'
          ? { ...fields, sections: JSON.parse(fields.sections_json) }
          : fields
      const input = validateActivityInput({ kind: initial.kind, fields: source })
      await onRun(id, input)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <section className="activity-card" aria-label={`${activityTools[initial.kind].label} draft`}>
      <ActivityCardHeader
        title={activityTools[initial.kind].label}
        expanded={expanded}
        controls={bodyId}
        onToggle={() => setExpanded((value) => !value)}
      >
        <span className="activity-muted">Draft</span>
        <ActivityRunButton
          label={submitting ? 'Starting…' : 'Run'}
          disabled={!connected || busy || submitting}
          onClick={runTool}
        />
        <ActivityLockButton locked={locked} onClick={onToggleLock} />
        {!hideRemove && (
          <ActivityRemoveButton label="Remove draft" onClick={onRemove} disabled={submitting} />
        )}
      </ActivityCardHeader>
      <div className="activity-card__body" id={bodyId} hidden={!expanded}>
        <form ref={form} onSubmit={(event) => void submit(event)}>
          <fieldset disabled={!connected || busy || submitting}>
            <ActivityToolFields
              input={{ ...initial, fields }}
              connected={connected}
              onChange={setFields}
            />
          </fieldset>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  )
}

export function ActivityHistoryCard({
  readOnly = false,
  activity,
  run,
  connected,
  busy,
  onInsert,
  onRemove,
  locked,
  onToggleLock
}: {
  readOnly?: boolean
  activity?: ActivityRecord
  run?: ActivityRun
  connected: boolean
  busy: boolean
  onInsert: (input: ActivityInput) => void
  onRemove: () => Promise<void>
  locked: boolean
  onToggleLock: () => void
}): React.JSX.Element {
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const bodyId = useId()
  async function remove(): Promise<void> {
    setRemoving(true)
    setError('')
    try {
      await onRemove()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setRemoving(false)
    }
  }
  const input = run?.input ?? activityInputFromRecord(activity!)
  const running = taskIsActive(run)
  const confirmed = Boolean(activity) && !running
  const status = confirmed ? 'completed' : (run?.status ?? 'completed')
  const timestamp = activity?.recorded_at ?? run?.startedAt
  const progress =
    status === 'completed'
      ? 100
      : run?.activityId
        ? 95
        : run?.events?.some((event) => event.type.startsWith('retrieval.'))
          ? 25
          : run?.events?.length
            ? 5
            : 0
  return (
    <>
      <section className="activity-card" aria-label={`${activityTools[input.kind].label} activity`}>
        <ActivityCardHeader
          title={activityTools[input.kind].label}
          expanded={expanded}
          controls={bodyId}
          onToggle={() => setExpanded((value) => !value)}
        >
          <span className="activity-card__status" data-status={status}>
            {status === 'starting'
              ? 'Starting'
              : status === 'queued'
                ? 'Queued'
                : status === 'running'
                  ? 'Running'
                  : status === 'completed'
                    ? 'Recorded'
                    : status === 'cancelled'
                      ? 'Cancelled'
                      : 'Failed'}
          </span>
          {running && (
            <button
              type="button"
              disabled={run?.cancelling}
              onClick={() => {
                void window.api
                  .cancelActivity(run!.id!)
                  .catch((failure) => setError(errorMessage(failure)))
              }}
            >
              {run?.cancelling ? 'Cancelling…' : 'Cancel'}
            </button>
          )}
          <ActivityRunButton
            label="Run again"
            disabled={!connected || busy || running || removing}
            onClick={() => onInsert(input)}
          />
          <ActivityLockButton locked={locked} onClick={onToggleLock} />
          {!activity?.turn_id && !readOnly && (
            <ActivityRemoveButton
              label={
                removing
                  ? 'Removing activity…'
                  : running
                    ? 'Cancel the activity before removing it'
                    : 'Remove activity'
              }
              disabled={!connected || running || removing}
              onClick={() => void remove()}
            />
          )}
        </ActivityCardHeader>
        <div className="activity-card__body" id={bodyId} hidden={!expanded}>
          <div className="activity-card__meta">
            {timestamp && (
              <time dateTime={timestamp}>
                <SearchHighlight text={formatResourceDate(timestamp)} field="date" />
              </time>
            )}
            {(activity?.sequence ?? run?.sequence) && (
              <span>
                <SearchHighlight text={`#${activity?.sequence ?? run?.sequence}`} field="number" />
              </span>
            )}
            {activity?.turn_id && <span>Used in an agent turn</span>}
          </div>
          <p className="activity-card__summary">
            <SearchHighlight text={activitySummary(input.kind, input.fields)} />
          </p>
          {Object.keys(input.fields).length > 0 && (
            <details className="activity-card__inputs">
              <summary>Inputs</summary>
              <dl className="activity-details">
                {Object.entries(input.fields).map(([key, value]) => (
                  <div key={key}>
                    <dt>
                      <SearchHighlight text={key.replaceAll('_', ' ')} />
                    </dt>
                    <dd>
                      <SearchHighlight
                        text={
                          typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)
                        }
                      />
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {run && (!confirmed || run.status === 'completed') && (
            <TaskProgress
              task={run}
              label={activityTools[input.kind].label}
              startingLabel="Starting activity…"
              percentage={progress}
              nextPercentage={progress < 5 ? 5 : progress < 25 ? 25 : progress < 95 ? 95 : 100}
              describe={describeRetrievalEvent}
            />
          )}
          {((!confirmed && run?.error) || error) && <p role="alert">{error || run?.error}</p>}
        </div>
      </section>
      {(activity || run?.activityId) && (
        <section
          className="activity-result"
          aria-label={`${activityTools[input.kind].label} result`}
        >
          <ActivityOutput
            activity={activity}
            run={run}
            connected={connected}
            busy={busy}
            onInsert={onInsert}
          />
        </section>
      )}
    </>
  )
}
