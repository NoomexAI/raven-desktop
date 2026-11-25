import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { taskIsActive, type OperationEvent } from '../../shared/backend'
import {
  evidenceKey,
  normalizeRetrievalResult,
  parseReconstructedFile,
  type EvidenceReference,
  type RetrievalInput,
  type RetrievalOperation,
  type RetrievalWorkspace
} from '../../shared/retrieval'

type Kind = RetrievalOperation['kind']
type OperationStatus = { status: string; error?: { message?: string } | null; is_finished: boolean }
type Dependencies = {
  submit: (path: string, body: object) => Promise<{ operation_id: string }>
  status: (id: string) => Promise<OperationStatus>
  cancel: (id: string) => Promise<unknown>
  events: (
    id: string,
    cursor: string | undefined,
    signal: AbortSignal,
    onEvent: (event: OperationEvent) => void,
    onPayload: (type: string, data: Record<string, unknown>) => void
  ) => Promise<boolean>
  lifetime: AbortSignal | (() => AbortSignal)
  publish: (workspace: RetrievalWorkspace) => void
}

export type RetrievalTasks = {
  snapshot: () => RetrievalWorkspace[]
  busy: (tabId: string) => boolean
  cancel: (tabId: string) => Promise<void>
  retrieve: (tabId: string, input: RetrievalInput) => Promise<void>
  reconstruct: (tabId: string, references: EvidenceReference[]) => Promise<void>
  reconstructEvidence: (tabId: string, references: EvidenceReference[]) => Promise<void>
}

export function createRetrievalTasks(deps: Dependencies): RetrievalTasks {
  const workspaces = new Map<string, RetrievalWorkspace>()
  function get(tabId: string): RetrievalWorkspace {
    return workspaces.get(tabId) ?? { tabId }
  }
  function update(tabId: string, kind: Kind, task: RetrievalOperation): void {
    const workspace = { ...get(tabId), [kind]: task }
    workspaces.set(tabId, workspace)
    deps.publish(workspace)
  }
  function busy(tabId: string): boolean {
    const workspace = get(tabId)
    return taskIsActive(workspace.retrieval) || taskIsActive(workspace.reconstruction)
  }
  async function cancel(tabId: string): Promise<void> {
    const workspace = get(tabId)
    const kind = taskIsActive(workspace.reconstruction) ? 'reconstruction' : 'retrieval'
    const task = workspace[kind]
    if (!task || !taskIsActive(task) || task.cancelling) return
    update(tabId, kind, { ...task, cancelling: true, error: undefined })
    if (!task.operationId) return
    try {
      await deps.cancel(task.operationId)
    } catch (error) {
      update(tabId, kind, { ...get(tabId)[kind]!, cancelling: false, error: message(error) })
    }
  }
  function fail(tabId: string, kind: Kind, error: unknown): void {
    const task = get(tabId)[kind]!
    update(tabId, kind, { ...task, status: 'failed', cancelling: false, error: message(error) })
  }
  async function track(tabId: string, kind: Kind, id: string): Promise<void> {
    const lifetime = typeof deps.lifetime === 'function' ? deps.lifetime() : deps.lifetime
    let cursor: string | undefined
    let completedRetries = 0
    while (
      !lifetime.aborted &&
      get(tabId)[kind]?.operationId === id &&
      taskIsActive(get(tabId)[kind])
    ) {
      const reconnect = AbortSignal.timeout(60_000)
      try {
        const finished = await deps.events(
          id,
          cursor,
          AbortSignal.any([lifetime, reconnect]),
          (event) => {
            const task = get(tabId)[kind]!
            if (task.events?.some((item) => item.id === event.id)) return
            cursor = event.id
            let next: RetrievalOperation = {
              ...task,
              events: [...(task.events ?? []), event],
              statusError: undefined,
              eventsUnavailable: false
            }
            if (event.type === 'operation.started') next.status = 'running'
            if (event.type === 'operation.completed') {
              next = { ...next, status: 'completed', cancelling: false }
              if (
                (kind === 'retrieval' && !next.result) ||
                (kind === 'reconstruction' && !next.files?.length)
              ) {
                next = {
                  ...next,
                  status: 'failed',
                  error: 'RAVEN completed the operation without returning its result.'
                }
              }
            } else if (event.type === 'operation.failed' || event.type === 'operation.cancelled') {
              next = {
                ...next,
                status: event.type === 'operation.failed' ? 'failed' : 'cancelled',
                cancelling: false,
                error: event.finalError
              }
            }
            update(tabId, kind, next)
          },
          (type, data) => {
            const task = get(tabId)[kind]!
            if (type === 'retrieval.result' && kind === 'retrieval') {
              update(tabId, kind, { ...task, result: normalizeRetrievalResult(data.result) })
            } else if (type === 'reconstruction.file' && kind === 'reconstruction') {
              const file = parseReconstructedFile(data)
              update(tabId, kind, {
                ...task,
                files: [
                  ...(task.files ?? []).filter(
                    (item) =>
                      item.knowledge_name !== file.knowledge_name ||
                      item.file_name !== file.file_name
                  ),
                  file
                ]
              })
            }
          }
        )
        if (finished && !taskIsActive(get(tabId)[kind])) return
      } catch (error) {
        if (lifetime.aborted) {
          fail(tabId, kind, 'RAVEN stopped before the operation finished.')
          return
        }
        if (!reconnect.aborted)
          update(tabId, kind, { ...get(tabId)[kind]!, statusError: message(error) })
      }
      if (!taskIsActive(get(tabId)[kind])) return
      try {
        const status = await deps.status(id)
        if (status.status === 'failed' || status.status === 'cancelled') {
          update(tabId, kind, {
            ...get(tabId)[kind]!,
            status: status.status,
            cancelling: false,
            error: status.error?.message
          })
          return
        }
        if (status.is_finished && ++completedRetries >= 4) {
          fail(tabId, kind, 'The operation finished, but its result events could not be recovered.')
          return
        }
      } catch (error) {
        update(tabId, kind, {
          ...get(tabId)[kind]!,
          statusError: message(error),
          eventsUnavailable: true
        })
      }
      await delay(1000, undefined, { signal: lifetime }).catch(() => {})
    }
    if (lifetime.aborted && taskIsActive(get(tabId)[kind]))
      fail(tabId, kind, 'RAVEN stopped before the operation finished.')
  }
  async function run(
    tabId: string,
    kind: Kind,
    path: string,
    body: object,
    input?: RetrievalInput
  ): Promise<void> {
    if (busy(tabId)) throw new Error('Wait for the current operation or cancel it first.')
    if (kind === 'retrieval') workspaces.set(tabId, { tabId })
    update(tabId, kind, {
      id: randomUUID(),
      kind,
      input,
      startedAt: new Date().toISOString(),
      status: 'starting',
      cancelling: false,
      events: []
    })
    try {
      const { operation_id: id } = await deps.submit(path, body)
      const task = get(tabId)[kind]!
      update(tabId, kind, { ...task, operationId: id, status: 'queued' })
      void track(tabId, kind, id).catch((error) => fail(tabId, kind, error))
      if (task.cancelling) {
        try {
          await deps.cancel(id)
        } catch (error) {
          update(tabId, kind, { ...get(tabId)[kind]!, cancelling: false, error: message(error) })
        }
      }
    } catch (error) {
      fail(tabId, kind, error)
    }
  }
  return {
    snapshot: (): RetrievalWorkspace[] => [...workspaces.values()],
    busy,
    cancel,
    retrieve: (tabId: string, input: RetrievalInput): Promise<void> =>
      run(
        tabId,
        'retrieval',
        `/retrieval/${input.method}`,
        { query: input.query, scope: { selections: input.selections }, ...input.options },
        input
      ),
    reconstructEvidence(tabId: string, references: EvidenceReference[]): Promise<void> {
      const unique = new Map(references.map((reference) => [evidenceKey(reference), reference]))
      if (!unique.size) throw new Error('Choose an evidence file with at least one section.')
      return run(tabId, 'reconstruction', '/reconstruction', { sections: [...unique.values()] })
    },
    reconstruct(tabId: string, references: EvidenceReference[]): Promise<void> {
      const retrieval = get(tabId).retrieval
      if (retrieval?.status !== 'completed' || !retrieval.result)
        throw new Error('Complete retrieval before reconstructing its results.')
      const available = new Set(retrieval.result.sections.map(evidenceKey))
      const selected = new Map(references.map((reference) => [evidenceKey(reference), reference]))
      if (!selected.size || [...selected.keys()].some((key) => !available.has(key)))
        throw new Error('Choose sections from the current retrieval results.')
      return run(tabId, 'reconstruction', '/reconstruction', { sections: [...selected.values()] })
    }
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'The RAVEN operation failed.'
}
