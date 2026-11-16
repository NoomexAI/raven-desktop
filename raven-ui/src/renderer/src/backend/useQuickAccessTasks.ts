import { useEffect, useState } from 'react'
import type { QuickAccessTasks } from '../../../shared/backend'

export function useQuickAccessTasks(): QuickAccessTasks {
  const [tasks, setTasks] = useState<QuickAccessTasks>({})
  useEffect(() => {
    let useSnapshot = true
    const unsubscribe = window.api.onQuickAccessTasks((current) => {
      useSnapshot = false
      setTasks(current)
    })
    void window.api.getQuickAccessTasks().then(
      (current) => {
        if (useSnapshot) setTasks(current)
      },
      () => undefined
    )
    return () => {
      useSnapshot = false
      unsubscribe()
    }
  }, [])
  return tasks
}
