import type { OperationEvent } from '../../../shared/backend'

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

export function describeModelEvent(event: OperationEvent): string {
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

export function modelEventDetail(event: OperationEvent): string {
  return event.model
    ? [event.provider, event.model, event.cached ? 'cached' : undefined].filter(Boolean).join(' · ')
    : ''
}

export const ingestionStages = {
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

export function getIngestionStage(
  event: OperationEvent
): (typeof ingestionStages)[keyof typeof ingestionStages] | undefined {
  if (
    event.type !== 'ingestion.progress' ||
    !event.stage ||
    !Object.hasOwn(ingestionStages, event.stage)
  ) {
    return
  }
  return ingestionStages[event.stage as keyof typeof ingestionStages]
}

export function describeIngestionEvent(event: OperationEvent): string {
  const stage = getIngestionStage(event)
  if (stage) {
    const count =
      event.total && event.completed !== undefined ? ` (${event.completed}/${event.total})` : ''
    return `${stage.label} · ${event.status ?? 'running'}${count}`
  }
  return event.type.replace(/^operation\./, 'ingestion ').replace(/[._]/g, ' ')
}
