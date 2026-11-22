import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { operationErrorMessage } from '../../shared/operation-error'
import {
  taskIsActive,
  type OperationEvent,
  type QuickAccessTaskSection,
  type QuickAccessTask,
  type QuickAccessTasks
} from '../../shared/backend'

type Operation = {
  status: Exclude<QuickAccessTask['status'], 'starting'>
  error?: { message?: string; details?: { model?: string } } | null
}

export function createQuickAccessTasks(
  read: (id: string) => Promise<Operation>,
  stop: (id: string) => Promise<Operation>,
  publish: (tasks: QuickAccessTasks) => void,
  readEvents: (
    id: string,
    cursor: string | undefined,
    signal: AbortSignal,
    onEvent: (event: OperationEvent) => void
  ) => Promise<boolean>
): {
  snapshot: () => QuickAccessTasks
  run: (
    section: QuickAccessTaskSection,
    submit: () => Promise<{ operation_id: string }>,
    details?: Pick<QuickAccessTask, 'knowledge' | 'sourcePath'>
  ) => Promise<void>
  cancel: (section: QuickAccessTaskSection) => Promise<void>
} {
  const tasks: QuickAccessTasks = {}
  const operations: Partial<Record<QuickAccessTaskSection, string>> = {}
  const streams: Partial<Record<QuickAccessTaskSection, AbortController>> = {}

  function update(section: QuickAccessTaskSection, task: QuickAccessTask): void {
    tasks[section] = task
    publish(tasks)
  }

  function record(section: QuickAccessTaskSection, operation: Operation): void {
    const task = tasks[section]
    if (!taskIsActive(task) || !task) return
    const next = { ...task, status: operation.status, statusError: undefined }
    if (!taskIsActive(next)) {
      next.cancelling = false
      next.error =
        operation.status === 'failed'
          ? (operationErrorMessage(operation.error) ?? 'RAVEN reported a failure.')
          : undefined
    }
    if (next.status !== task.status || task.statusError) update(section, next)
  }

  async function sendCancel(section: QuickAccessTaskSection, id: string): Promise<void> {
    try {
      const operation = await stop(id)
      if (operations[section] === id) record(section, operation)
    } catch (error) {
      const task = tasks[section]
      if (operations[section] === id && task && taskIsActive(task)) {
        update(section, {
          ...task,
          cancelling: false,
          error: error instanceof Error ? error.message : 'Cancellation failed.'
        })
      }
    }
  }

  function fail(section: QuickAccessTaskSection, error: unknown): void {
    const task = tasks[section]
    if (!task || !taskIsActive(task)) return
    update(section, {
      ...task,
      status: 'failed',
      cancelling: false,
      error: error instanceof Error ? error.message : 'The task could not be completed.'
    })
  }

  async function track(section: QuickAccessTaskSection, id: string): Promise<void> {
    let failures = 0
    while (operations[section] === id && taskIsActive(tasks[section])) {
      try {
        const operation = await read(id)
        if (operations[section] !== id) return
        record(section, operation)
        failures = 0
      } catch (error) {
        const task = tasks[section]
        if (operations[section] !== id || !task || !taskIsActive(task)) return
        failures += 1
        if (failures === 3) {
          update(section, {
            ...task,
            statusError:
              error instanceof Error && error.name === 'TimeoutError'
                ? 'The status request timed out. RAVEN may still be processing the task.'
                : error instanceof Error
                  ? error.message
                  : 'RAVEN did not return a status.'
          })
        }
      }
      if (operations[section] === id && taskIsActive(tasks[section])) {
        await delay(failures >= 3 ? 5000 : 1000)
      }
    }
  }

  async function trackEvents(
    section: QuickAccessTaskSection,
    id: string,
    signal: AbortSignal
  ): Promise<void> {
    let cursor: string | undefined
    for (let attempt = 0; attempt < 3 && !signal.aborted; attempt++) {
      try {
        const finished = await readEvents(id, cursor, signal, (event) => {
          const task = tasks[section]
          if (!task || signal.aborted || task.events?.some(({ id }) => id === event.id)) return
          cursor = event.id
          attempt = 0
          update(section, { ...task, events: [...(task.events ?? []), event] })
          switch (event.type) {
            case 'operation.completed':
              record(section, { status: 'completed' })
              break
            case 'operation.cancelled':
              record(section, { status: 'cancelled' })
              break
            case 'operation.failed':
              record(section, { status: 'failed', error: { message: event.finalError } })
              break
          }
        })
        if (finished) return
      } catch {
        // Reconnect from the last delivered event; operation status is polled independently.
      }
      if (!signal.aborted) await delay(1000)
    }
    const task = tasks[section]
    if (!signal.aborted && task) {
      update(section, { ...task, eventsUnavailable: true })
    }
  }

  return {
    snapshot: () => tasks,
    async run(section, submit, details) {
      if (taskIsActive(tasks[section]))
        throw new Error('A task is already running in this section.')
      streams[section]?.abort()
      delete operations[section]
      update(section, {
        ...details,
        id: randomUUID(),
        startedAt: new Date().toISOString(),
        status: 'starting',
        cancelling: false
      })
      try {
        const { operation_id: id } = await submit()
        operations[section] = id
        const stream = new AbortController()
        streams[section] = stream
        void trackEvents(section, id, stream.signal)
        if (tasks[section]?.cancelling) void sendCancel(section, id)
        void track(section, id)
      } catch (error) {
        fail(section, error)
      }
    },
    async cancel(section) {
      const task = tasks[section]
      if (!task || !taskIsActive(task) || task.cancelling) return
      update(section, { ...task, cancelling: true, error: undefined })
      const id = operations[section]
      if (id) await sendCancel(section, id)
    }
  }
}
