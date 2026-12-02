import { useEffect, useRef, useState, type ReactNode } from 'react'
import { taskIsActive, type OperationEvent, type QuickAccessTask } from '../../../shared/backend'
import { OperationEventList } from './OperationEventList'
import './task-progress.css'

const progressTimeConstantMs = 8_000
const milestoneTransitionMs = 240
const completionHoldMs = 500

function AnimatedProgress({
  confirmed,
  next,
  status,
  label,
  completed,
  action
}: {
  confirmed: number
  next: number
  status: string
  label: string
  completed: boolean
  action?: ReactNode
}): React.JSX.Element | null {
  const [displayed, setDisplayed] = useState(confirmed)
  const [hidden, setHidden] = useState(completed)
  const displayedRef = useRef(confirmed)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const startedAt = performance.now()
    const previous = displayedRef.current
    const transition = previous === confirmed ? 0 : milestoneTransitionMs
    const minimumGap = Math.min(0.01, (next - confirmed) / 100)
    let frame: number
    let hideTimer: number | undefined

    function show(value: number): void {
      displayedRef.current = value
      setDisplayed(value)
    }

    function finish(): void {
      show(100)
      hideTimer = window.setTimeout(() => setHidden(true), completionHoldMs)
    }

    function animate(now: number): void {
      if (motion.matches) {
        if (completed) finish()
        else show(confirmed)
        return
      }

      const elapsed = now - startedAt
      if (elapsed < transition) {
        const fraction = elapsed / transition
        const eased = fraction * (2 - fraction)
        show(previous + (confirmed - previous) * eased)
        frame = requestAnimationFrame(animate)
        return
      }

      if (completed) {
        finish()
        return
      }

      const remaining =
        (next - confirmed) * Math.exp(-(elapsed - transition) / progressTimeConstantMs)
      show(next - Math.max(minimumGap, remaining))
      if (remaining > minimumGap) frame = requestAnimationFrame(animate)
    }

    frame = requestAnimationFrame((now) => {
      if (!completed) setHidden(false)
      animate(now)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(hideTimer)
    }
  }, [completed, confirmed, next])

  if (completed && hidden) return null

  const percentage = Math.floor(displayed * 10) / 10
  return (
    <div className="task-progress__indicator">
      <div className="task-progress__label">
        <span role="status">{completed ? '' : status}</span>
        <span>{percentage}%</span>
      </div>
      <div
        className="task-progress__bar"
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Estimated ${label.toLowerCase()} progress`}
      >
        <div
          className="task-progress__fill"
          style={{ width: `${displayed}%` }}
          aria-hidden="true"
        />
      </div>
      {action && <div className="task-progress__action">{action}</div>}
    </div>
  )
}

export function TaskProgress({
  task,
  label,
  startingLabel,
  percentage,
  nextPercentage,
  describe,
  detail,
  action
}: {
  task: QuickAccessTask
  label: string
  startingLabel: string
  percentage: number
  nextPercentage: number
  describe: (event: OperationEvent) => string
  detail?: (event: OperationEvent) => string
  action?: ReactNode
}): React.JSX.Element {
  const latest = task.events?.findLast(({ type }) => !type.startsWith('operation.task.'))
  const outcome = /^operation\.(completed|failed|cancelled)$/.exec(latest?.type ?? '')?.[1]
  const state =
    task.status === 'failed' || task.status === 'cancelled' ? task.status : (outcome ?? task.status)
  const completed = state === 'completed'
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
      {!showProgress && state !== 'completed' && (
        <div className="task-progress__label">
          <span role="status">{status}</span>
        </div>
      )}
      {(showProgress || completed) && (
        <AnimatedProgress
          confirmed={completed ? 100 : percentage}
          next={completed ? 100 : task.cancelling ? percentage : nextPercentage}
          status={status}
          label={label}
          completed={completed}
          action={showProgress ? action : undefined}
        />
      )}
      {task.eventsUnavailable && <p role="status">RAVEN’s event stream is unavailable.</p>}
      {task.statusError && <p role="status">Status check failed. Retrying… {task.statusError}</p>}
      <details>
        <summary>Status history</summary>
        <OperationEventList events={task.events ?? []} describe={describe} detail={detail} />
      </details>
    </section>
  )
}
