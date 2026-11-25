import { useEffect, useState } from 'react'
import type { AgentTurn } from '../../../shared/agent'
import { errorMessage } from './errorMessage'

export function useAgentHistory(
  conversationId: string | undefined,
  connected: boolean,
  revision: string
): {
  turns: AgentTurn[]
  loading: boolean
  error: string
  refresh: () => void
} {
  const [history, setHistory] = useState<{ id: string; turns: AgentTurn[] }>()
  const [loaded, setLoaded] = useState('')
  const [failure, setFailure] = useState<{ id: string; message: string }>()
  const [refresh, setRefresh] = useState(0)
  const key = JSON.stringify([conversationId, connected, revision, refresh])
  useEffect(() => {
    if (!conversationId || !connected) return
    let current = true
    void window.api.getAgentHistory(conversationId).then(
      (turns) => {
        if (current) {
          setHistory({ id: conversationId, turns })
          setLoaded(key)
          setFailure(undefined)
        }
      },
      (error) => {
        if (current) {
          setFailure({ id: conversationId, message: errorMessage(error) })
          setLoaded(key)
        }
      }
    )
    return () => {
      current = false
    }
  }, [conversationId, connected, key])
  return {
    turns: history && history.id === conversationId ? history.turns : [],
    loading: connected && !!conversationId && loaded !== key,
    error: failure && failure.id === conversationId ? failure.message : '',
    refresh: () => setRefresh((previous) => previous + 1)
  }
}
