import { basename } from 'node:path'
import type { BackendStatus, QuickAccessTasks, StatusHistoryEntry } from '../../shared/backend'

export function createStatusHistory(publish: (entry: StatusHistoryEntry) => void): {
  selectProfile: (id: string) => void
  record: (entry: StatusHistoryEntry) => void
  snapshot: () => StatusHistoryEntry[]
  recordStartup: (status: BackendStatus) => void
  recordTasks: (tasks: QuickAccessTasks) => void
} {
  let entries = new Map<string, StatusHistoryEntry>()
  let lastTasks: QuickAccessTasks = {}
  const profiles = new Map<
    string,
    { entries: Map<string, StatusHistoryEntry>; tasks: QuickAccessTasks }
  >()

  function record(entry: StatusHistoryEntry): void {
    entries.set(entry.id, entry)
    publish(entry)
  }

  return {
    selectProfile(id: string): void {
      let state = profiles.get(id)
      if (!state) {
        state = { entries: new Map(), tasks: {} }
        profiles.set(id, state)
      }
      entries = state.entries
      lastTasks = state.tasks
    },
    record,
    snapshot: (): StatusHistoryEntry[] => [...entries.values()],
    recordStartup(status: BackendStatus): void {
      const previous = entries.get('startup')
      const timestamp = new Date().toISOString()
      record({
        id: 'startup',
        kind: 'startup',
        label: 'RAVEN startup',
        startedAt: previous?.startedAt ?? timestamp,
        status:
          status.state === 'connected'
            ? 'completed'
            : status.state === 'unavailable'
              ? 'failed'
              : 'starting',
        error: status.state === 'unavailable' ? status.message : undefined,
        events: [...(previous?.events ?? []), { id: timestamp, timestamp, type: status.state }]
      })
    },
    recordTasks(tasks: QuickAccessTasks): void {
      for (const kind of ['models', 'ingestion'] as const) {
        const task = tasks[kind]
        if (!task?.id || !task.startedAt || lastTasks[kind] === task) continue
        lastTasks[kind] = task
        record({
          id: task.id,
          kind,
          label: task.sourcePath ? basename(task.sourcePath) : 'Model configuration',
          knowledge: task.knowledge,
          startedAt: task.startedAt,
          status: task.status,
          events: task.events ?? [],
          error: task.error,
          eventsUnavailable: task.eventsUnavailable
        })
      }
    }
  }
}
