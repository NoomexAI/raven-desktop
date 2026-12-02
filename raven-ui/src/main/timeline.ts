import { Worker } from 'node:worker_threads'
import { join } from 'node:path'
import {
  defaultTimelineLayout,
  validTimelineLayout,
  type TimelineLayout,
  type TimelineRecency,
  type TimelineRecencyUpdate,
  type TimelineSnapshot
} from '../shared/timeline'
import type { TimelineOperation, TimelineReply } from './timelines/protocol'

type Waiting = {
  resolve: (reply: TimelineReply) => void
  reject: (error: Error) => void
}
type Job = { operation: TimelineOperation; waiting: Waiting[] }

export function createTimelineStore(
  directory: string,
  onRecencyChanged?: (update: TimelineRecencyUpdate) => void
): {
  get: (profile: string, conversationId: string) => Promise<TimelineLayout>
  readSaved: (profile: string, conversationId: string) => Promise<TimelineLayout | null>
  replace: (profile: string, snapshots: TimelineSnapshot[]) => Promise<void>
  save: (profile: string, conversationId: string, value: unknown) => Promise<void>
  listRecency: (profile: string) => Promise<TimelineRecency>
  touchRecency: (profile: string, conversationId: string) => Promise<void>
  setRecencyListener: (listener: (update: TimelineRecencyUpdate) => Promise<void>) => void
  flush: () => Promise<void>
  close: (discardFailures?: boolean) => Promise<void>
  discardFailures: () => void
} {
  let worker: Worker | undefined
  let current: (Job & { id: number }) | undefined
  let nextId = 0
  let closing = false
  let closed = false
  const queue: Job[] = []
  const failedSaves = new Map<string, Error>()
  let recencyListener: ((update: TimelineRecencyUpdate) => Promise<void>) | undefined
  const recencyUpdates = new Set<Promise<void>>()
  const key = (operation: Extract<TimelineOperation, { kind: 'save' }>): string =>
    `${operation.profile}:${operation.conversationId}`

  function finish(reply: TimelineReply): void {
    if (!current || current.id !== reply.id) return
    const job = current
    current = undefined
    const error = reply.error ? new Error(reply.error) : undefined
    const operation = job.operation
    if (operation.kind === 'close') worker = undefined
    if (operation.kind === 'save') {
      if (error) failedSaves.set(key(operation), error)
      else failedSaves.delete(key(operation))
    }
    if (
      !error &&
      reply.editedAt !== undefined &&
      (operation.kind === 'save' || operation.kind === 'touch')
    ) {
      try {
        const update = {
          profileId: operation.profile,
          conversationId: operation.conversationId,
          editedAt: reply.editedAt
        }
        onRecencyChanged?.(update)
        if (recencyListener) {
          const pending = recencyListener(update).catch((error) => {
            console.error('Could not mark the conversation edited:', error)
          })
          recencyUpdates.add(pending)
          void pending.then(() => recencyUpdates.delete(pending))
        }
      } catch (error) {
        console.error('Could not notify the workspace of a timeline edit:', error)
      }
    }
    for (const waiting of job.waiting) {
      if (error) waiting.reject(error)
      else waiting.resolve(reply)
    }
    pump()
  }

  function startWorker(): Worker {
    const started = new Worker(join(__dirname, 'timelines/worker.js'), {
      workerData: { directory }
    })
    worker = started
    started.on('message', (reply: TimelineReply) => {
      if (worker === started) finish(reply)
    })
    const failed = (error: Error): void => {
      if (worker !== started) return
      worker = undefined
      const jobs = [...(current ? [current] : []), ...queue.splice(0)]
      current = undefined
      for (const job of jobs) {
        if (job.operation.kind === 'save') failedSaves.set(key(job.operation), error)
        for (const waiting of job.waiting) waiting.reject(error)
      }
    }
    started.once('error', failed)
    started.once('exit', (code) =>
      failed(new Error(`Timeline storage worker stopped (code ${code}).`))
    )
    return started
  }

  function pump(): void {
    if (current || !queue.length) return
    const job = queue.shift()!
    if (job.operation.kind === 'flush') {
      const error = failedSaves.values().next().value
      for (const waiting of job.waiting) {
        if (error) waiting.reject(error)
        else waiting.resolve({ id: 0 })
      }
      pump()
      return
    }
    if (job.operation.kind === 'close' && !worker) {
      for (const waiting of job.waiting) waiting.resolve({ id: 0 })
      pump()
      return
    }
    current = { ...job, id: ++nextId }
    try {
      const target = worker ?? startWorker()
      target.postMessage({ ...job.operation, id: current.id })
    } catch (error) {
      finish({ id: current.id, error: error instanceof Error ? error.message : String(error) })
    }
  }

  function enqueue(operation: TimelineOperation): Promise<TimelineReply> {
    return new Promise((resolve, reject) => {
      const waiting = { resolve, reject }
      const last = queue.at(-1)
      if (
        operation.kind === 'save' &&
        last?.operation.kind === 'save' &&
        key(last.operation) === key(operation)
      ) {
        last.operation = operation
        last.waiting.push(waiting)
      } else queue.push({ operation, waiting: [waiting] })
      pump()
    })
  }

  function validate(profile: string, conversationId?: string): void {
    if (closing || closed) throw new Error('Timeline storage is closing.')
    if (
      !/^[\w-]{1,100}$/.test(profile) ||
      (conversationId !== undefined && !/^[\w-]{1,100}$/.test(conversationId))
    )
      throw new Error('Invalid profile or conversation.')
  }

  async function readSaved(
    profile: string,
    conversationId: string
  ): Promise<TimelineLayout | null> {
    validate(profile, conversationId)
    return (await enqueue({ kind: 'get', profile, conversationId })).layout ?? null
  }

  return {
    discardFailures() {
      failedSaves.clear()
    },
    async get(profile, conversationId) {
      return (await readSaved(profile, conversationId)) ?? defaultTimelineLayout()
    },
    readSaved,
    async listRecency(profile) {
      validate(profile)
      return (await enqueue({ kind: 'recency', profile })).recency!
    },
    setRecencyListener(listener) {
      recencyListener = listener
    },
    async touchRecency(profile, conversationId) {
      validate(profile, conversationId)
      await enqueue({ kind: 'touch', profile, conversationId })
    },
    async replace(profile, snapshots) {
      for (const { conversationId, layout } of snapshots) {
        validate(profile, conversationId)
        if (layout !== null && !validTimelineLayout(layout))
          throw new Error('Invalid timeline editor layout.')
      }
      if (snapshots.length)
        await enqueue({ kind: 'replace', profile, snapshots: structuredClone(snapshots) })
    },
    async save(profile, conversationId, value) {
      validate(profile, conversationId)
      if (!validTimelineLayout(value)) {
        const error = new Error('Invalid timeline editor layout.')
        failedSaves.set(`${profile}:${conversationId}`, error)
        throw error
      }
      await enqueue({ kind: 'save', profile, conversationId, layout: structuredClone(value) })
    },
    async flush() {
      await enqueue({ kind: 'flush' })
      await Promise.all(recencyUpdates)
    },
    async close(discardFailures = false) {
      if (closed) return
      if (closing) throw new Error('Timeline storage is already closing.')
      closing = true
      try {
        if (!discardFailures) await enqueue({ kind: 'flush' })
        const previous = worker
        await enqueue({ kind: 'close' })
        if (worker === previous) worker = undefined
        closed = true
      } finally {
        closing = false
      }
    }
  }
}
