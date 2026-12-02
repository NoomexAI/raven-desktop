import type { QuickAccessTask } from './backend'
import type { ReconstructedFile } from './retrieval'
import { validateEvidence } from './retrieval-input'
import type { PageOrder } from './pagination'

export const activityTools = {
  list_knowledges: {
    command: 'list_knowledges',
    label: 'List knowledges',
    description: 'List the knowledge base.'
  },
  list_files: {
    command: 'list_files',
    label: 'List files',
    description: 'List files in a knowledge.'
  },
  list_sections: {
    command: 'list_sections',
    label: 'List sections',
    description: 'Browse one page of section metadata or content.'
  },
  retrieval: {
    command: 'retrieve',
    label: 'Retrieve',
    description: 'Search within this conversation’s scope.'
  },
  reconstruction: {
    command: 'reconstruct',
    label: 'Reconstruct',
    description: 'Reconstruct source files from evidence.'
  }
} as const
export type ActivityKind = keyof typeof activityTools
export type ActivityInput = { kind: ActivityKind; fields: Record<string, unknown> }
export type ActivityRecord = {
  activity_id: string
  operation_id: string
  sequence: number
  kind: ActivityKind
  started_at: string
  recorded_at: string
  turn_id: string | null
  details: Record<string, unknown>
}
export type ActivityPage = { items: ActivityRecord[]; next_cursor: number | null }
export type ActivityRun = QuickAccessTask & {
  id: string
  startedAt: string
  conversationId: string
  cardId: string
  input: ActivityInput
  operationId?: string
  activityId?: string
  sequence?: number
  result?: unknown
  files?: ReconstructedFile[]
  removed?: boolean
}
export const activityChannels = {
  list: 'activities:list',
  run: 'activities:run',
  cancel: 'activities:cancel',
  remove: 'activities:remove',
  snapshot: 'activities:snapshot',
  changed: 'activities:changed'
} as const
export interface ActivitiesApi {
  listActivities(
    conversationId: string,
    after?: number,
    order?: PageOrder,
    limit?: number
  ): Promise<ActivityPage>
  runActivity(conversationId: string, cardId: string, input: ActivityInput): Promise<void>
  cancelActivity(runId: string): Promise<void>
  removeActivity(conversationId: string, activityId?: string, runId?: string): Promise<void>
  getActivityRuns(): Promise<ActivityRun[]>
  onActivityRun(listener: (run: ActivityRun) => void): () => void
}

export function activityIdentifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value))
    throw new Error('Invalid conversation or activity identifier.')
  return value
}
export function activityCursor(value: unknown = 0): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Choose a nonnegative whole-number cursor.')
  return value
}
export function validateActivityInput(value: unknown): ActivityInput {
  if (
    !value ||
    typeof value !== 'object' ||
    !('kind' in value) ||
    typeof value.kind !== 'string' ||
    !Object.hasOwn(activityTools, value.kind) ||
    !('fields' in value) ||
    !value.fields ||
    typeof value.fields !== 'object' ||
    Array.isArray(value.fields)
  )
    throw new Error('Choose a valid activity tool.')
  const kind = value.kind as ActivityKind
  const source = value.fields as Record<string, unknown>
  const fields: Record<string, unknown> = {}
  const text = (key: string, max = 32768): string => {
    const value = source[key]
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > max ||
      value === '.' ||
      value === '..'
    )
      throw new Error(`Enter a valid ${key.replaceAll('_', ' ')}.`)
    return value.trim()
  }
  if (['list_files', 'list_sections'].includes(kind))
    fields.knowledge_name = text('knowledge_name', 255)
  if (kind === 'list_sections') fields.file_id = text('file_id', 512)
  if (kind === 'list_sections') {
    fields.limit = source.limit === undefined ? 20 : activityCursor(source.limit)
    if (Number(fields.limit) < 1 || Number(fields.limit) > 50)
      throw new Error('Section limit must be between 1 and 50.')
    fields.after_section_index = activityCursor(source.after_section_index)
    if (source.get_content !== undefined && typeof source.get_content !== 'boolean')
      throw new Error('Include content must be on or off.')
    fields.get_content = source.get_content ?? false
  }
  if (kind === 'retrieval') {
    fields.query = text('query')
    if (
      !['embedded', 'hierarchical', 'vector_conditioned', 'agreement'].includes(
        String(source.retrieval_mode)
      )
    )
      throw new Error('Choose a retrieval mode.')
    fields.retrieval_mode = source.retrieval_mode
  }
  if (kind === 'reconstruction') fields.sections = validateEvidence(source.sections)
  return { kind, fields }
}

export function activityRequest(
  conversationId: string,
  input: ActivityInput
): { path: string; body?: object } {
  const base = `/conversations/${encodeURIComponent(activityIdentifier(conversationId))}/activities`
  const { kind, fields } = validateActivityInput(input)
  const knowledge = encodeURIComponent(String(fields.knowledge_name))
  const file = encodeURIComponent(String(fields.file_id))
  if (kind === 'list_knowledges') return { path: `${base}/knowledges` }
  if (kind === 'list_files') return { path: `${base}/knowledges/${knowledge}/files` }
  if (kind === 'list_sections')
    return {
      path: `${base}/knowledges/${knowledge}/files/${file}/sections?${new URLSearchParams({ limit: String(fields.limit), after_section_index: String(fields.after_section_index), order: 'asc', get_content: String(fields.get_content) })}`
    }
  return { path: `${base}/${kind}`, body: fields }
}
