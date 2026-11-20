import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { activityRequest, type ActivityInput, type ActivityRun } from '../../shared/activities'
import { taskIsActive, type OperationEvent } from '../../shared/backend'
import { parseReconstructedFile } from '../../shared/retrieval'

type Dependencies = {
  submit: (path: string, body?: object) => Promise<{ operation_id: string }>
  status: (
    id: string
  ) => Promise<{ status: string; is_finished: boolean; error?: { message?: string } | null }>
  cancel: (id: string) => Promise<unknown>
  remove: (conversationId: string, activityId: string) => Promise<unknown>
  events: (
    id: string,
    cursor: string | undefined,
    signal: AbortSignal,
    onEvent: (event: OperationEvent) => void,
    onPayload: (type: string, data: Record<string, unknown>) => void
  ) => Promise<boolean>
  lifetime: () => AbortSignal
  publish: (run: ActivityRun) => void
}
export function createActivityTasks(deps: Dependencies): {
  snapshot: () => ActivityRun[]
  cancel: (id: string) => Promise<void>
  remove: (conversationId: string, activityId?: string, runId?: string) => Promise<void>
  run: (conversationId: string, cardId: string, input: ActivityInput) => Promise<void>
} {
  const runs = new Map<string, ActivityRun>()
  const update = (id: string, patch: Partial<ActivityRun>): void => {
    const next = { ...runs.get(id)!, ...patch }
    runs.set(id, next)
    deps.publish(next)
  }
  const message = (error: unknown): string =>
    error instanceof Error ? error.message : String(error)
  async function cancel(id: string): Promise<void> {
    const run = runs.get(id)
    if (!run || !taskIsActive(run) || run.cancelling) return
    update(id, { cancelling: true, error: undefined })
    if (!run.operationId) return
    try {
      await deps.cancel(run.operationId)
    } catch (error) {
      update(id, { cancelling: false, error: message(error) })
    }
  }
  async function track(id: string, lifetime: AbortSignal): Promise<void> {
    let cursor: string | undefined
    let completedRetries = 0
    while (!lifetime.aborted && taskIsActive(runs.get(id))) {
      try {
        const operationId = runs.get(id)!.operationId!
        await deps.events(
          operationId,
          cursor,
          AbortSignal.any([lifetime, AbortSignal.timeout(60000)]),
          (event) => {
            const run = runs.get(id)!
            if (run.events?.some((previous) => previous.id === event.id)) return
            cursor = event.id
            const patch: Partial<ActivityRun> = {
              events: [...(run.events ?? []), event],
              eventsUnavailable: false,
              statusError: undefined
            }
            if (event.type === 'operation.started') patch.status = 'running'
            if (event.type === 'operation.completed') {
              patch.status = run.activityId ? 'completed' : 'failed'
              patch.error = run.activityId
                ? undefined
                : 'RAVEN finished without confirming a recorded activity. Refresh history before retrying.'
              patch.cancelling = false
            } else if (event.type === 'operation.failed' || event.type === 'operation.cancelled') {
              patch.status = event.type === 'operation.failed' ? 'failed' : 'cancelled'
              patch.error = event.finalError
              patch.cancelling = false
            }
            update(id, patch)
          },
          (type, data) => {
            const run = runs.get(id)!
            if (type === 'conversation.activity.recorded') {
              if (
                data.conversation_id !== run.conversationId ||
                typeof data.activity_id !== 'string' ||
                typeof data.sequence !== 'number'
              )
                throw new Error('Invalid recorded activity response.')
              update(id, {
                activityId: data.activity_id,
                sequence: data.sequence,
                result: data.result
              })
            } else if (type === 'reconstruction.file') {
              const file = parseReconstructedFile(data)
              const files = (run.files ?? []).filter(
                (item) =>
                  item.knowledge_name !== file.knowledge_name || item.file_name !== file.file_name
              )
              update(id, { files: [...files, file] })
            }
          }
        )
        if (!taskIsActive(runs.get(id))) return
      } catch (error) {
        if (lifetime.aborted) break
        update(id, { eventsUnavailable: true, statusError: message(error) })
      }
      if (lifetime.aborted) break
      try {
        const status = await deps.status(runs.get(id)!.operationId!)
        if (status.status === 'failed' || status.status === 'cancelled') {
          update(id, { status: status.status, error: status.error?.message, cancelling: false })
          return
        }
        if (status.is_finished && ++completedRetries >= 4) {
          const recorded = Boolean(runs.get(id)!.activityId)
          update(id, {
            status: recorded ? 'completed' : 'failed',
            cancelling: false,
            error: recorded
              ? undefined
              : 'The result events could not be recovered. Refresh recorded history before retrying.'
          })
          return
        }
      } catch (error) {
        update(id, { statusError: message(error), eventsUnavailable: true })
      }
      await delay(1000, undefined, { signal: lifetime }).catch(() => {})
    }
    if (taskIsActive(runs.get(id)))
      update(id, {
        status: 'failed',
        cancelling: false,
        error:
          'RAVEN disconnected. Refresh history after reconnecting to check whether the activity was recorded.'
      })
  }
  return {
    snapshot: (): ActivityRun[] => [...runs.values()],
    cancel,
    async remove(conversationId: string, activityId?: string, runId?: string): Promise<void> {
      const run = runId ? runs.get(runId) : undefined
      if (runId && (!run || run.conversationId !== conversationId))
        throw new Error('This activity does not belong to the conversation.')
      if (run && taskIsActive(run))
        throw new Error('Cancel the running activity before removing it.')
      if (activityId && run?.activityId && activityId !== run.activityId)
        throw new Error('The activity reference does not match this run.')
      const recordedId = activityId ?? run?.activityId
      if (!recordedId && !run) throw new Error('Choose an activity to remove.')
      if (recordedId) await deps.remove(conversationId, recordedId)
      for (const candidate of runs.values()) {
        if (
          candidate.conversationId === conversationId &&
          (candidate.id === runId || (recordedId && candidate.activityId === recordedId))
        )
          update(candidate.id, { removed: true })
      }
    },
    async run(conversationId: string, cardId: string, input: ActivityInput): Promise<void> {
      const request = activityRequest(conversationId, input)
      if (
        [...runs.values()].some((run) => run.conversationId === conversationId && taskIsActive(run))
      )
        throw new Error('Wait for this conversation’s running activity or cancel it first.')
      const id = randomUUID()
      const lifetime = deps.lifetime()
      runs.set(id, {
        id,
        conversationId,
        cardId,
        input,
        status: 'starting',
        cancelling: false,
        startedAt: new Date().toISOString(),
        events: []
      })
      deps.publish(runs.get(id)!)
      try {
        const { operation_id: operationId } = await deps.submit(request.path, request.body)
        update(id, { operationId, status: 'queued' })
        void track(id, lifetime).catch((error) =>
          update(id, { status: 'failed', cancelling: false, error: message(error) })
        )
        if (runs.get(id)!.cancelling) {
          try {
            await deps.cancel(operationId)
          } catch (error) {
            update(id, { cancelling: false, error: message(error) })
          }
        }
      } catch (error) {
        update(id, { status: 'failed', error: message(error), cancelling: false })
      }
    }
  }
}
