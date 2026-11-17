import type { OperationEvent, QuickAccessTask } from '../../../shared/backend'
import { TaskProgress } from './TaskProgress'
import { describeIngestionEvent, getIngestionStage, ingestionStages } from './operationEventLabels'

function estimatedProgress(events: readonly OperationEvent[]): number {
  return events.reduce((percentage, event) => {
    const stage = getIngestionStage(event)
    if (!stage) return percentage
    const fraction =
      event.status === 'completed'
        ? 1
        : event.total && event.total > 0
          ? Math.max(0, Math.min(1, (event.completed ?? 0) / event.total))
          : 0
    return Math.max(percentage, stage.start + (stage.end - stage.start) * fraction)
  }, 0)
}

export function IngestionProgress({ task }: { task: QuickAccessTask }): React.JSX.Element {
  const events = task.events ?? []
  const percentage = estimatedProgress(events)
  const progress = events.findLast((event) => getIngestionStage(event) !== undefined)
  const stage = progress && getIngestionStage(progress)
  const nextSection =
    stage &&
    progress?.total &&
    progress.completed !== undefined &&
    progress.completed < progress.total
      ? stage.start + (stage.end - stage.start) * ((progress.completed + 1) / progress.total)
      : undefined
  const nextPercentage =
    nextSection !== undefined && nextSection > percentage
      ? nextSection
      : (Object.values(ingestionStages).find(({ end }) => end > percentage)?.end ?? 100)

  return (
    <TaskProgress
      task={task}
      label="Ingestion"
      startingLabel="Submitting document…"
      percentage={percentage}
      nextPercentage={nextPercentage}
      describe={describeIngestionEvent}
    />
  )
}
