import { useCallback, useMemo, type Dispatch, type ReactNode } from 'react'
import type { ToolTabState } from '../../../shared/tool-state'
import type { WorkspaceTabsAction } from './tabs'
import { ToolStateContext } from './tool-state-context'

const emptyState: ToolTabState = {}
export function ToolStateProvider({
  state = emptyState,
  tabId,
  dispatch,
  children
}: {
  state?: ToolTabState
  tabId: string
  dispatch: Dispatch<WorkspaceTabsAction>
  children: ReactNode
}): React.JSX.Element {
  const update = useCallback(
    (patch: Partial<ToolTabState>) => dispatch({ type: 'tool-state', id: tabId, patch }),
    [dispatch, tabId]
  )
  const value = useMemo(() => ({ state, update }), [state, update])
  return <ToolStateContext.Provider value={value}>{children}</ToolStateContext.Provider>
}
