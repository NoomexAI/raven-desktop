import type { Conversation } from '../../../shared/backend'
import type { ViewerDocument } from './viewer'
import type { ToolTabState } from '../../../shared/tool-state'

export type WorkspaceTab = {
  toolState?: ToolTabState
  id: string
  title: string
  kind: 'navigation' | 'retrieval' | 'find' | 'reconstruction' | 'activity' | 'viewer' | 'pack'
  viewer?: ViewerDocument
  conversation?: Conversation
}
export type WorkspaceTabsState = {
  tabs: WorkspaceTab[]
  activeId?: string
  lastConversationId?: string
}
export type WorkspaceTabsAction =
  | { type: 'clear' }
  | { type: 'tool-state'; id: string; patch: Partial<ToolTabState> }
  | { type: 'restore'; state: WorkspaceTabsState }
  | { type: 'open'; tab: WorkspaceTab }
  | { type: 'select'; id: string }
  | { type: 'update-conversation'; conversation: Conversation }
  | { type: 'close'; id: string }
  | { type: 'move'; id: string; targetId: string; side: 'before' | 'after' }

export function workspaceTabsReducer(
  state: WorkspaceTabsState,
  action: WorkspaceTabsAction
): WorkspaceTabsState {
  if (action.type === 'clear') return { tabs: [] }
  if (action.type === 'tool-state') {
    const previous = state.tabs.find((tab) => tab.id === action.id)?.toolState ?? {}
    if (
      Object.entries(action.patch).every(
        ([key, value]) =>
          JSON.stringify(previous[key as keyof ToolTabState]) === JSON.stringify(value)
      )
    )
      return state
    return {
      ...state,
      tabs: state.tabs.map((tab) =>
        tab.id === action.id ? { ...tab, toolState: { ...tab.toolState, ...action.patch } } : tab
      )
    }
  }
  if (action.type === 'restore')
    return state.tabs.length
      ? state
      : {
          ...action.state,
          lastConversationId: action.state.tabs.find((tab) => tab.id === action.state.activeId)
            ?.conversation?.conversation_id
        }
  if (action.type === 'open')
    return {
      tabs: state.tabs.some((tab) => tab.id === action.tab.id)
        ? state.tabs.map((tab) => (tab.id === action.tab.id ? action.tab : tab))
        : [...state.tabs, action.tab],
      activeId: action.tab.id,
      lastConversationId: action.tab.conversation?.conversation_id ?? state.lastConversationId
    }
  if (action.type === 'update-conversation')
    return {
      ...state,
      tabs: state.tabs.map((tab) =>
        tab.conversation?.conversation_id === action.conversation.conversation_id
          ? {
              ...tab,
              title: action.conversation.title || 'Untitled conversation',
              conversation: action.conversation
            }
          : tab
      )
    }
  if (action.type === 'select') {
    const selected = state.tabs.find((tab) => tab.id === action.id)
    return selected
      ? {
          ...state,
          activeId: action.id,
          lastConversationId: selected.conversation?.conversation_id ?? state.lastConversationId
        }
      : state
  }
  if (action.type === 'move') {
    if (action.id === action.targetId) return state
    const tab = state.tabs.find((item) => item.id === action.id)
    const tabs = state.tabs.filter((item) => item.id !== action.id)
    const target = tabs.findIndex((item) => item.id === action.targetId)
    if (!tab || target < 0) return state
    tabs.splice(target + (action.side === 'after' ? 1 : 0), 0, tab)
    return tabs.every((item, index) => item === state.tabs[index]) ? state : { ...state, tabs }
  }
  const index = state.tabs.findIndex((tab) => tab.id === action.id)
  if (index < 0) return state
  const tabs = state.tabs.filter((tab) => tab.id !== action.id)
  const activeId =
    state.activeId === action.id ? tabs[Math.min(index, tabs.length - 1)]?.id : state.activeId
  return {
    tabs,
    activeId,
    lastConversationId:
      tabs.find((tab) => tab.id === activeId)?.conversation?.conversation_id ??
      state.lastConversationId
  }
}
