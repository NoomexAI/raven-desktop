import type { OperationEvent, QuickAccessTask } from '../../../shared/backend'
import { TaskProgress } from './TaskProgress'

const operationLabels: Record<string, string> = {
  'operation.queued': 'Configuration queued',
  'operation.started': 'Configuration started',
  'operation.completed': 'Configuration completed',
  'operation.failed': 'Configuration failed',
  'operation.cancelled': 'Configuration cancelled'
}

const modelActions: Record<string, string> = {
  load: 'Load',
  preload: 'Preload',
  unload: 'Unload'
}

function eventLabel(event: OperationEvent): string {
  if (operationLabels[event.type]) return operationLabels[event.type]

  const model = /^model\.(load|preload|unload)_(llm|embedding)\.(\w+)$/.exec(event.type)
  if (model) {
    const [, action, role, status] = model
    const label = role === 'llm' ? 'language model' : 'embedding model'
    return `${modelActions[action]} ${label} · ${status}`
  }

  if (event.type.startsWith('operation.task.') && event.task) {
    const task =
      event.task === 'nraven.configure_models'
        ? 'Configure model pair'
        : event.task.replace(/^model\./, '').replaceAll('_', ' ')
    return `${task} · ${event.type.slice('operation.task.'.length)}`
  }
  return event.type.replace(/[._]/g, ' ')
}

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
  return (
    <TaskProgress
      task={task}
      label="Configuration"
      startingLabel="Applying…"
      percentage={estimatedProgress(task)}
      describe={eventLabel}
      detail={(event) =>
        event.model
          ? [event.provider, event.model, event.cached ? 'cached' : undefined]
              .filter(Boolean)
              .join(' · ')
          : ''
      }
    />
  )
}
