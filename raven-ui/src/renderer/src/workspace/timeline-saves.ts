import type { TimelineLayout } from '../../../shared/timeline'

const pending = new Set<Promise<void>>()

export function saveTimelineLayoutSnapshot(
  conversationId: string,
  layout: TimelineLayout
): Promise<void> {
  const task = window.api.saveTimeline(conversationId, layout)
  pending.add(task)
  void task.then(
    () => pending.delete(task),
    () => pending.delete(task)
  )
  return task
}

export async function flushTimelineSaves(): Promise<void> {
  while (pending.size) await Promise.all([...pending])
}
