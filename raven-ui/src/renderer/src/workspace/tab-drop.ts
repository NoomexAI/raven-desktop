export type TabDropTarget = { id: string; side: 'before' | 'after' }
export type TabBounds = { id: string; left: number; right: number }

export function tabDropTarget(
  tabs: TabBounds[],
  sourceId: string,
  x: number
): TabDropTarget | undefined {
  const remaining = tabs.filter((tab) => tab.id !== sourceId)
  for (const tab of remaining) {
    if (x <= tab.right)
      return { id: tab.id, side: x < (tab.left + tab.right) / 2 ? 'before' : 'after' }
  }
  const last = remaining.at(-1)
  return last ? { id: last.id, side: 'after' } : undefined
}

export function tabScrollVelocity(x: number, left: number, right: number): number {
  const edge = Math.min(40, (right - left) / 3)
  if (edge <= 0) return 0
  if (x < left + edge) return -600 * Math.min(1, (left + edge - x) / edge)
  if (x > right - edge) return 600 * Math.min(1, (x - right + edge) / edge)
  return 0
}
