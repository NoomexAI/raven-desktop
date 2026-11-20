import { useEffect, useState } from 'react'
import type { ActivityRun } from '../../../shared/activities'

export function useActivityRuns(): ActivityRun[] {
  const [runs, setRuns] = useState(() => new Map<string, ActivityRun>())
  useEffect(() => {
    let current = true
    const updates = new Map<string, ActivityRun>()
    const unsubscribe = window.api.onActivityRun((run) => {
      updates.set(run.id!, run)
      setRuns((previous) => new Map(previous).set(run.id!, run))
    })
    window.api.getActivityRuns().then(
      (snapshot) => {
        if (current)
          setRuns(new Map([...snapshot.map((run) => [run.id!, run] as const), ...updates]))
      },
      () => undefined
    )
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return [...runs.values()]
}
