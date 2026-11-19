export type NavigationHistory<T> = { entries: T[]; index: number }

export function recordNavigation<T>(
  history: NavigationHistory<T>,
  entry: T,
  samePage: (a: T, b: T) => boolean
): NavigationHistory<T> {
  if (samePage(history.entries[history.index], entry)) {
    return {
      ...history,
      entries: history.entries.map((item, index) => (index === history.index ? entry : item))
    }
  }
  const entries = [...history.entries.slice(0, history.index + 1), entry]
  return { entries, index: entries.length - 1 }
}
