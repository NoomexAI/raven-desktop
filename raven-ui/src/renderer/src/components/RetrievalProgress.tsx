import type { RetrievalOperation } from '../../../shared/retrieval'
import { TaskProgress } from './TaskProgress'
import { describeRetrievalEvent } from './operationEventLabels'

export function RetrievalProgress({
  operation
}: {
  operation: RetrievalOperation
}): React.JSX.Element {
  const events = operation.events ?? []
  const percentage =
    operation.status === 'completed'
      ? 100
      : operation.result
        ? 95
        : operation.kind === 'reconstruction'
          ? Math.min(90, 15 + (operation.files?.length ?? 0) * 15)
          : events.some(
                (event) => event.type.startsWith('retrieval.') && event.type.endsWith('.completed')
              )
            ? 80
            : events.some((event) => event.type === 'retrieval.hierarchical.read')
              ? 50
              : events.some((event) => event.type.startsWith('retrieval.'))
                ? 20
                : events.length
                  ? 5
                  : 0
  const next = [5, 20, 50, 80, 95, 100].find((value) => value > percentage) ?? 100
  return (
    <TaskProgress
      task={operation}
      label={operation.kind === 'retrieval' ? 'Retrieval' : 'Reconstruction'}
      startingLabel={
        operation.kind === 'retrieval' ? 'Starting retrieval…' : 'Starting reconstruction…'
      }
      percentage={percentage}
      nextPercentage={next}
      describe={describeRetrievalEvent}
    />
  )
}
