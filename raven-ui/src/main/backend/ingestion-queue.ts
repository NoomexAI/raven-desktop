import { randomUUID } from 'node:crypto'
import {
  taskIsActive,
  type IngestionQueueItem,
  type IngestionQueueSnapshot,
  type QuickAccessTask
} from '../../shared/backend'

// Give the finished progress bar time to reach 100% and remain visible.
const advanceDelayMs = 850

export function createIngestionQueue({
  run,
  cancel,
  publish
}: {
  run: (item: IngestionQueueItem) => Promise<void>
  cancel: () => Promise<void>
  publish: (snapshot: IngestionQueueSnapshot) => void
}) {
  let mode: IngestionQueueSnapshot['mode'] = 'idle'
  let active: IngestionQueueItem | undefined
  let items: IngestionQueueItem[] = []
  const completedByKnowledge = new Map<string, number>()

  function snapshot(): IngestionQueueSnapshot {
    return {
      mode,
      activeId: active?.id,
      items,
      completedByKnowledge: Object.fromEntries(completedByKnowledge)
    }
  }

  function notify(): void {
    publish(snapshot())
  }

  function advance(): void {
    if (mode !== 'running' || active) return
    const next = items.find((item) => item.status === 'pending')
    if (!next) {
      mode = 'idle'
      notify()
      return
    }
    next.status = 'running'
    active = next
    notify()
    void run(next).catch((failure) => {
      update({
        status: 'failed',
        cancelling: false,
        error: failure instanceof Error ? failure.message : 'Could not start ingestion.'
      })
    })
  }

  function update(task: QuickAccessTask): void {
    const item = active
    if (!item || item.task === task) return
    item.task = task
    if (item.status !== 'running' || taskIsActive(task)) {
      notify()
      return
    }

    if (task.status === 'cancelled' && mode === 'paused') {
      item.status = 'pending'
      item.task = undefined
      active = undefined
      notify()
      return
    }

    if (task.status === 'completed') {
      item.status = 'completed'
      completedByKnowledge.set(item.knowledge, (completedByKnowledge.get(item.knowledge) ?? 0) + 1)
    } else {
      item.status = task.status === 'cancelled' ? 'cancelled' : 'failed'
    }
    notify()
    setTimeout(() => {
      active = undefined
      if (mode === 'cancelling') mode = 'idle'
      if (mode === 'running') advance()
      else notify()
    }, advanceDelayMs)
  }

  function start(): void {
    if (mode === 'cancelling') return
    if (mode === 'paused' && active?.status === 'running') return
    mode = 'running'
    notify()
    advance()
  }

  return {
    snapshot,
    update,
    start,
    add(knowledge: string, sources: string[], startNow: boolean): void {
      if (mode === 'cancelling') throw new Error('Wait for the queue to finish cancelling.')
      for (const sourcePath of sources) {
        items.push({ id: randomUUID(), knowledge, sourcePath, status: 'pending' })
      }
      if (startNow && mode === 'idle') start()
      else {
        notify()
        advance()
      }
    },
    async pause(): Promise<void> {
      if (mode === 'idle' || mode === 'cancelling') return
      mode = 'paused'
      notify()
      if (active?.status === 'running') await cancel()
    },
    async cancelAll(): Promise<void> {
      for (const item of items) {
        if (item.status === 'pending') item.status = 'cancelled'
      }
      const cancelling = active?.status === 'running'
      mode = cancelling ? 'cancelling' : 'idle'
      notify()
      if (cancelling) await cancel()
    },
    clearHistory(knowledge?: string): void {
      items = items.filter(
        (item) =>
          item === active ||
          item.status === 'pending' ||
          (knowledge !== undefined && item.knowledge !== knowledge)
      )
      notify()
    }
  }
}
