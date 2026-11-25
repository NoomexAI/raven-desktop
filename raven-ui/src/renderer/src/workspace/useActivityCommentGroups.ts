import { useState } from 'react'
import type { ActivityExpansion } from './activity-view'

export function useActivityCommentGroups(command?: ActivityExpansion): {
  isExpanded: (id: string) => boolean
  setExpanded: (id: string, expanded: boolean) => void
} {
  const [state, setState] = useState<{
    command?: ActivityExpansion
    overrides: Map<string, boolean>
  }>({ overrides: new Map() })
  return {
    isExpanded: (id) =>
      (state.command === command ? state.overrides.get(id) : undefined) ??
      command?.expanded ??
      true,
    setExpanded: (id, expanded) =>
      setState((previous) => ({
        command,
        overrides: new Map(previous.command === command ? previous.overrides : []).set(id, expanded)
      }))
  }
}
