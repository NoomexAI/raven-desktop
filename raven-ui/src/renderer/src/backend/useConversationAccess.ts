import { useEffect, useState } from 'react'
import type { ConversationAccessState } from '../../../shared/conversation-access'

export function useConversationAccess(
  ids: string[],
  connected: boolean,
  refreshKey?: string | number
): Map<string, ConversationAccessState> {
  const [states, setStates] = useState(new Map<string, ConversationAccessState>())
  const idsKey = JSON.stringify([...new Set(ids)].sort())
  useEffect(() => {
    if (!connected) return
    const ids: string[] = JSON.parse(idsKey)
    let active = true
    let generation = 0
    const refresh = (): void => {
      const version = ++generation
      for (const id of ids)
        void window.api.getConversationAccess(id).then(
          (access) => {
            if (active && version === generation)
              setStates((previous) => new Map(previous).set(id, { access }))
          },
          (error) => {
            if (active && version === generation)
              setStates((previous) => new Map(previous).set(id, { error: String(error) }))
          }
        )
    }
    refresh()
    const unsubscribe = window.api.onConversationAccessChanged(refresh)
    window.addEventListener('focus', refresh)
    const interval = window.setInterval(refresh, 30000)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener('focus', refresh)
      window.clearInterval(interval)
    }
  }, [idsKey, connected, refreshKey])
  return states
}
