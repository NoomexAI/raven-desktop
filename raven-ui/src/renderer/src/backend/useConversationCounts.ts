import { useEffect, useState } from 'react'
import type { ActivitiesApi } from '../../../shared/activities'
import type { AgentApi } from '../../../shared/agent'
import { errorMessage } from './errorMessage'

type Counts = { committedActivities: number; turns: number }

export async function loadConversationCounts(
  api: Pick<ActivitiesApi, 'listActivities'> & Pick<AgentApi, 'getAgentHistory'>,
  conversationId: string
): Promise<Counts> {
  async function countActivities(): Promise<number> {
    let count = 0
    let cursor = 0
    for (;;) {
      const page = await api.listActivities(conversationId, cursor)
      count += page.items.filter((item) => item.turn_id !== null).length
      if (page.next_cursor === null) return count
      if (page.next_cursor <= cursor) throw new Error('RAVEN returned an invalid activity cursor.')
      cursor = page.next_cursor
    }
  }
  const [committedActivities, history] = await Promise.all([
    countActivities(),
    api.getAgentHistory(conversationId)
  ])
  return { committedActivities, turns: new Set(history.map((turn) => turn.turn_id)).size }
}

export function useConversationCounts(
  conversationId: string | undefined,
  connected: boolean,
  refreshKey?: string
): { counts?: Counts; error?: string; loading: boolean } {
  const key = JSON.stringify([conversationId, connected, refreshKey])
  const [result, setResult] = useState<{ key: string; counts?: Counts; error?: string }>()
  useEffect(() => {
    if (!connected || !conversationId) return
    let current = true
    void loadConversationCounts(window.api, conversationId).then(
      (counts) => {
        if (current) setResult({ key, counts })
      },
      (error) => {
        if (current) setResult({ key, error: errorMessage(error) })
      }
    )
    return () => {
      current = false
    }
  }, [conversationId, connected, key])
  return {
    counts: connected && result?.key === key ? result.counts : undefined,
    error: connected && result?.key === key ? result.error : undefined,
    loading: !!conversationId && connected && result?.key !== key
  }
}
