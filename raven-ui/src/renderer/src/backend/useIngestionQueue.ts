import { useEffect, useState } from 'react'
import type { IngestionQueueSnapshot } from '../../../shared/backend'

export function useIngestionQueue(): IngestionQueueSnapshot {
  const [queue, setQueue] = useState<IngestionQueueSnapshot>({
    mode: 'idle',
    items: [],
    completedByKnowledge: {}
  })

  useEffect(() => {
    let useSnapshot = true
    const unsubscribe = window.api.onIngestionQueue((current) => {
      useSnapshot = false
      setQueue(current)
    })
    void window.api.getIngestionQueue().then(
      (current) => {
        if (useSnapshot) setQueue(current)
      },
      () => undefined
    )
    return () => {
      useSnapshot = false
      unsubscribe()
    }
  }, [])

  return queue
}
