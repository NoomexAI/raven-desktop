import type { OperationEvent, QuickAccessTask } from '../../../shared/backend'
import { TaskProgress } from './TaskProgress'

const stages = {
  source_validation: { label: 'Validate source', start: 0, end: 4 },
  source_snapshot: { label: 'Stage source', start: 4, end: 8 },
  parsing: { label: 'Parse document', start: 8, end: 18 },
  sectioning: { label: 'Split into sections', start: 18, end: 30 },
  metadata_extraction: { label: 'Extract section metadata', start: 30, end: 70 },
  chunking: { label: 'Split sections into chunks', start: 70, end: 75 },
  embedding: { label: 'Generate embeddings', start: 75, end: 90 },
  vector_storage: { label: 'Store vectors', start: 90, end: 96 },
  metadata_commit: { label: 'Save document metadata', start: 96, end: 99 }
}

function getStage(event: OperationEvent): (typeof stages)[keyof typeof stages] | undefined {
  if (event.type !== 'ingestion.progress' || !event.stage || !Object.hasOwn(stages, event.stage)) {
    return
  }
  return stages[event.stage as keyof typeof stages]
}

function describe(event: OperationEvent): string {
  const stage = getStage(event)
  if (stage) {
    const count =
      event.total && event.completed !== undefined ? ` (${event.completed}/${event.total})` : ''
    return `${stage.label} · ${event.status ?? 'running'}${count}`
  }
  return event.type.replace(/^operation\./, 'ingestion ').replace(/[._]/g, ' ')
}

function estimatedProgress(events: readonly OperationEvent[]): number {
  return events.reduce((percentage, event) => {
    const stage = getStage(event)
    if (!stage) return percentage
    const fraction =
      event.status === 'completed'
        ? 1
        : event.total && event.total > 0
          ? Math.max(0, Math.min(1, (event.completed ?? 0) / event.total))
          : 0
    return Math.max(percentage, Math.round(stage.start + (stage.end - stage.start) * fraction))
  }, 0)
}

export function IngestionProgress({ task }: { task: QuickAccessTask }): React.JSX.Element {
  return (
    <TaskProgress
      task={task}
      label="Ingestion"
      startingLabel="Submitting document…"
      percentage={estimatedProgress(task.events ?? [])}
      describe={describe}
    />
  )
}
