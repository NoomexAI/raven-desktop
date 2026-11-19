import { useEffect, useState } from 'react'
import type { RetrievalWorkspace } from '../../../shared/retrieval'

export function useRetrievalWorkspaces(): Map<string, RetrievalWorkspace> {
  const [workspaces, setWorkspaces] = useState(() => new Map<string, RetrievalWorkspace>())
  useEffect(() => {
    let current = true
    const updates = new Map<string, RetrievalWorkspace>()
    const unsubscribe = window.api.onRetrievalWorkspace((workspace) => {
      updates.set(workspace.tabId, workspace)
      setWorkspaces((previous) => new Map(previous).set(workspace.tabId, workspace))
    })
    void window.api.getRetrievalWorkspaces().then(
      (snapshot) => {
        if (current)
          setWorkspaces(
            new Map([
              ...snapshot.map((workspace) => [workspace.tabId, workspace] as const),
              ...updates
            ])
          )
      },
      () => undefined
    )
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return workspaces
}
