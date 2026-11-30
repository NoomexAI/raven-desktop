import { useEffect, useState } from 'react'

export function useTimelineRecency(): ReadonlyMap<string, number> {
  const [times, setTimes] = useState(() => new Map<string, number>())
  useEffect(() => {
    let active = true
    const unsubscribe = window.api.onTimelineRecencyChanged(({ conversationId, editedAt }) => {
      if (!active) return
      setTimes((previous) =>
        editedAt > (previous.get(conversationId) ?? 0)
          ? new Map(previous).set(conversationId, editedAt)
          : previous
      )
    })
    void window.api.getTimelineRecency().then(
      (saved) => {
        if (!active) return
        setTimes((previous) => {
          const next = new Map(previous)
          for (const [id, editedAt] of Object.entries(saved))
            if (editedAt > (next.get(id) ?? 0)) next.set(id, editedAt)
          return next
        })
      },
      () => undefined
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return times
}
