import { useContext, useId, useRef, useState, type FormEvent } from 'react'
import {
  activityTools,
  validateActivityInput,
  type ActivityInput,
  type ActivityRecord,
  type ActivityRun
} from '../../../shared/activities'
import { taskIsActive } from '../../../shared/backend'
import { activityInputFromRecord } from '../workspace/activity-content'
import { activityHeaderTitle } from '../workspace/activity-result-summary'
import { errorMessage } from '../backend/errorMessage'
import { ActivityToolFields } from './ActivityToolFields'
import { ActivityOutput } from './ActivityOutput'
import { ActivityRemoveButton } from './ActivityRemoveButton'
import { ActivityLockButton } from './ActivityLockButton'
import { ActivityCardHeader } from './ActivityCardHeader'
import { ActivityRunButton } from './ActivityRunButton'
import { TaskProgress } from './TaskProgress'
import { describeRetrievalEvent } from './operationEventLabels'
import { ActivityInputSummary } from './ActivityInputSummary'
import { SearchHighlightFieldContext } from '../workspace/search-highlight-context'
import { ActivityMetadata, ActivityStatusDetails } from './ActivityStatusDetails'
import { useActivityDisclosure } from '../workspace/activity-view'

export function ActivityDraftCard({
  hideRemove = false,
  runBlocked = false,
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
  runBlocked?: boolean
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
  const [expanded, setExpanded] = useActivityDisclosure(true, false, 'header')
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
    if (submitting || busy || !connected || runBlocked) return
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
        kind={initial.kind}
        status={<span className="activity-card__status">Draft</span>}
        expanded={expanded}
        controls={bodyId}
        onToggle={() => setExpanded((value) => !value)}
      >
        <ActivityRunButton
          label={
            runBlocked
              ? 'Run or remove the earlier activity first'
              : submitting
                ? 'Starting…'
                : 'Run'
          }
          disabled={!connected || busy || submitting || runBlocked}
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
  retryBlocked = false,
  onRetry,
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
  retryBlocked?: boolean
  onRetry?: (input: ActivityInput) => Promise<void>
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
  const [retrying, setRetrying] = useState(false)
  const [expanded, setExpanded] = useActivityDisclosure(true, true, 'header')
  const bodyId = useId()
  const searchField = useContext(SearchHighlightFieldContext)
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
  const retryable = !activity && !run?.activityId && (status === 'failed' || status === 'cancelled')
  async function retry(): Promise<void> {
    if (!onRetry || retryBlocked || retrying || busy || !connected) return
    setError('')
    setRetrying(true)
    try {
      await onRetry(input)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setRetrying(false)
    }
  }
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
          title={activityHeaderTitle(input, activity, run)}
          kind={input.kind}
          status={
            <ActivityStatusDetails
              timestamp={timestamp}
              sequence={activity?.sequence ?? run?.sequence}
              turnId={activity?.turn_id}
              fields={input.fields}
              status={status}
              label={
                status === 'completed'
                  ? activity?.turn_id
                    ? 'Committed'
                    : 'Recorded'
                  : status === 'cancelled'
                    ? 'Cancelled'
                    : status === 'failed'
                      ? 'Failed'
                      : status === 'starting'
                        ? 'Starting'
                        : status === 'queued'
                          ? 'Queued'
                          : 'Running'
              }
            />
          }
          expanded={expanded}
          controls={`${bodyId} ${bodyId}-result`}
          onToggle={() => setExpanded((value) => !value)}
        >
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
            label={
              retryable
                ? retryBlocked
                  ? 'Run or remove the earlier activity first'
                  : 'Retry'
                : 'Run again'
            }
            disabled={
              !connected ||
              busy ||
              running ||
              removing ||
              retrying ||
              (retryable && (retryBlocked || !onRetry))
            }
            onClick={() => (retryable ? void retry() : onInsert(input))}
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
              disabled={!connected || running || removing || retrying}
              onClick={() => void remove()}
            />
          )}
        </ActivityCardHeader>
        <div className="activity-card__body" id={bodyId} hidden={!expanded}>
          <ActivityInputSummary input={input} activity={activity} />
          {(searchField === 'date' || searchField === 'number') && (
            <ActivityMetadata
              timestamp={timestamp}
              sequence={activity?.sequence ?? run?.sequence}
            />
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
          id={`${bodyId}-result`}
          hidden={!expanded}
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
