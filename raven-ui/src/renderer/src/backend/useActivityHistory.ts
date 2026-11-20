import { useEffect, useState } from 'react'
import { activityTools, type ActivityRecord } from '../../../shared/activities'
import { errorMessage } from './errorMessage'

export function useActivityHistory(
  conversationId: string,
  connected: boolean,
  recordedRevision: string
): { items: ActivityRecord[]; error: string; loading: boolean; refresh: () => void } {
  const [items, setItems] = useState<ActivityRecord[]>([])
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loaded, setLoaded] = useState('')
  const revision = JSON.stringify([conversationId, connected, recordedRevision, refresh])
  useEffect(() => {
    if (!connected) return
    let current = true
    async function load(): Promise<void> {
      const items: ActivityRecord[] = []
      let cursor = 0
      do {
        const page = await window.api.listActivities(conversationId, cursor)
        if (!current) return
        items.push(...page.items.filter((item) => Object.hasOwn(activityTools, item.kind)))
        if (page.next_cursor === null) break
        if (page.next_cursor <= cursor)
          throw new Error('RAVEN returned an invalid activity cursor.')
        cursor = page.next_cursor
      } while (current)
      if (current) {
        setItems(items)
        setError('')
        setLoaded(revision)
      }
    }
    void load().catch((failure) => {
      if (current) {
        setError(errorMessage(failure))
        setLoaded(revision)
      }
    })
    return () => {
      current = false
    }
  }, [connected, conversationId, revision])
  return {
    items,
    error,
    loading: connected && loaded !== revision,
    refresh: () => setRefresh((value) => value + 1)
  }
}
