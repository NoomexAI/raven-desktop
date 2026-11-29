import { useState } from 'react'
import type { TimelineExpansion } from './timeline-view'

export function useTimelineCommentGroups(command?: TimelineExpansion): {
  isExpanded: (id: string) => boolean
  setExpanded: (id: string, expanded: boolean) => void
} {
  const [state, setState] = useState<{
    command?: TimelineExpansion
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
