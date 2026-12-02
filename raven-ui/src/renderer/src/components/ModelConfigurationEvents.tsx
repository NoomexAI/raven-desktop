import type { QuickAccessTask } from '../../../shared/backend'
import { TaskProgress } from './TaskProgress'
import { UiIcon } from './UiIcon'
import { describeModelEvent, modelEventDetail } from './operationEventLabels'

function estimatedProgress(task: QuickAccessTask): number {
  const events = new Set(task.events?.map(({ type }) => type))
  if (task.status === 'completed' || events.has('operation.completed')) return 100

  const started = events.has('operation.started') || events.has('operation.task.started')
  const loaded = ['llm', 'embedding'].filter((role) => events.has(`model.load_${role}.completed`))
  const preloaded = ['llm', 'embedding'].filter((role) =>
    events.has(`model.preload_${role}.completed`)
  )
  return (started ? 10 : 0) + loaded.length * 35 + preloaded.length * 7
}

export function ModelConfigurationEvents({ task }: { task: QuickAccessTask }): React.JSX.Element {
  const percentage = estimatedProgress(task)
  const nextPercentage =
    [10, 45, 80, 87, 94, 100].find((milestone) => milestone > percentage) ?? 100
  return (
    <TaskProgress
      task={task}
      label="Configuration"
      startingLabel="Applying…"
      percentage={percentage}
      nextPercentage={nextPercentage}
      describe={describeModelEvent}
      detail={modelEventDetail}
      action={
        <button
          className="icon-button model-progress__cancel"
          type="button"
          aria-label="Cancel model configuration"
          data-tooltip="Cancel model configuration"
          disabled={task.cancelling}
          onClick={() => void window.api.cancelQuickAccessTask('models')}
        >
          <UiIcon name="close" size={16} weight="regular" />
        </button>
      }
    />
  )
}
