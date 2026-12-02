import { useEffect, useState, useRef, useMemo, type Dispatch } from 'react'
import { useGeneralPreferences } from '../preferences/general-context'
import type { WorkspaceTab, WorkspaceTabsAction, WorkspaceTabsState } from './tabs'
import type { SavedWorkspace } from '../../../shared/general'
import type { Conversation } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'

const titles = {
  pack: 'Pack',
  navigation: 'Navigate',
  retrieval: 'Retrieve',
  find: 'Find',
  reconstruction: 'Reconstruct'
}

export function useWorkspacePreferences(
  workspace: WorkspaceTabsState,
  dispatch: Dispatch<WorkspaceTabsAction>,
  connected: boolean
): string {
  const { initial, preferences } = useGeneralPreferences()
  const lastSaved = useRef('')
  const [ready, setReady] = useState(
    !initial?.preferences.restoreTabs || !initial.workspace.tabs.length
  )
  const [error, setError] = useState('')
  useEffect(() => {
    if (ready || !connected || !initial) return
    let current = true
    async function restore(): Promise<void> {
      const saved = initial!.workspace
      const ids = [
        ...new Set(
          saved.tabs.flatMap((tab) =>
            tab.kind === 'timeline' && tab.conversationId ? [tab.conversationId] : []
          )
        )
      ]
      const conversations: (Conversation | null)[] = []
      for (let index = 0; current && index < ids.length; index += 4)
        conversations.push(
          ...(await Promise.all(
            ids.slice(index, index + 4).map((id) => window.api.getConversation(id))
          ))
        )
      const tabs: WorkspaceTab[] = saved.tabs.flatMap((tab): WorkspaceTab[] => {
        if (tab.kind !== 'timeline')
          return [{ id: tab.id, kind: tab.kind, title: titles[tab.kind], toolState: tab.state }]
        const conversation = conversations.find(
          (item) => item?.conversation_id === tab.conversationId
        )
        return conversation
          ? [
              {
                id: tab.id,
                kind: 'timeline',
                title: conversation.title || 'Untitled conversation',
                conversation
              }
            ]
          : []
      })
      if (current) {
        dispatch({
          type: 'restore',
          state: {
            tabs,
            activeId: tabs.some((tab) => tab.id === saved.activeId) ? saved.activeId : tabs[0]?.id
          }
        })
        setReady(true)
      }
    }
    void restore().catch((failure) => {
      if (current) {
        setError(errorMessage(failure))
        setReady(true)
      }
    })
    return () => {
      current = false
    }
  }, [ready, connected, initial, dispatch])
  const saved = useMemo(() => {
    const tabs: SavedWorkspace['tabs'] = workspace.tabs
      .flatMap((tab) =>
        tab.kind === 'viewer'
          ? []
          : [
              {
                id: tab.id,
                kind: tab.kind,
                ...(preferences.restoreTabs && tab.toolState ? { state: tab.toolState } : {}),
                ...(tab.conversation ? { conversationId: tab.conversation.conversation_id } : {})
              }
            ]
      )
      .slice(0, 100)
    return {
      tabs,
      activeId: tabs.some((tab) => tab.id === workspace.activeId) ? workspace.activeId : tabs[0]?.id
    }
  }, [workspace, preferences.restoreTabs])
  const serialized = JSON.stringify(saved)
  useEffect(() => {
    if (!ready || !initial || (error && !workspace.tabs.length) || lastSaved.current === serialized)
      return
    const timer = window.setTimeout(() => {
      void window.api.saveWorkspace(JSON.parse(serialized)).then(
        () => {
          lastSaved.current = serialized
        },
        (failure) => setError(errorMessage(failure))
      )
    }, 200)
    return () => window.clearTimeout(timer)
  }, [serialized, ready, initial, error, workspace.tabs.length])
  return error
}
