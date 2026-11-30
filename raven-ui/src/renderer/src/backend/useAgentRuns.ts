import { useEffect, useState } from 'react'
import type { AgentRun } from '../../../shared/agent'

export function useAgentRuns(): AgentRun[] {
  const [runs, setRuns] = useState(new Map<string, AgentRun>())
  useEffect(() => {
    let active = true
    const updates = new Map<string, AgentRun>()
    const unsubscribe = window.api.onAgentRun((run) => {
      updates.set(run.id, run)
      setRuns((previous) => new Map(previous).set(run.id, run))
    })
    void window.api.getAgentRuns().then(
      (snapshot) => {
        if (active) setRuns(new Map([...snapshot.map((run) => [run.id, run] as const), ...updates]))
      },
      () => undefined
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return [...runs.values()].filter((run) => run.status !== 'cancelled')
}
