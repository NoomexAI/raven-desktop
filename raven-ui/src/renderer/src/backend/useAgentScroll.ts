import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import {
  createAgentScrollController,
  type AgentScrollController,
  type AgentScrollPosition
} from '../workspace/agent-scroll'

export function useAgentScroll(
  viewport: RefObject<HTMLDivElement | null>,
  content: RefObject<HTMLDivElement | null>,
  conversationId: string | undefined,
  ready: boolean
): (conversationId: string) => void {
  const positions = useRef(new Map<string, AgentScrollPosition>())
  const active = useRef<{ id: string; controller: AgentScrollController } | undefined>(undefined)
  useLayoutEffect(() => {
    if (!conversationId || !viewport.current || !content.current) return
    const position = positions.current.get(conversationId) ?? { top: 0, following: true }
    positions.current.set(conversationId, position)
    const controller = createAgentScrollController(viewport.current, content.current, position)
    active.current = { id: conversationId, controller }
    return () => {
      controller.dispose()
      active.current = undefined
    }
  }, [conversationId, viewport, content])
  useLayoutEffect(() => {
    active.current?.controller.setReady(ready)
  }, [conversationId, ready])
  return useCallback((id: string) => {
    const position = positions.current.get(id)
    if (position) position.following = true
    if (active.current?.id === id) active.current.controller.followLatest()
  }, [])
}
