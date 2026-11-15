import { useEffect, useState } from 'react'
import type { BackendStatus } from '../../../shared/backend'

export function useBackendStatus(): BackendStatus {
  const [status, setStatus] = useState<BackendStatus>({ state: 'starting' })

  useEffect(() => {
    let acceptSnapshot = true
    const unsubscribe = window.api.onStatusChange((next) => {
      acceptSnapshot = false
      setStatus(next)
    })
    void window.api.getStatus().then(
      (initial) => {
        if (acceptSnapshot) setStatus(initial)
      },
      () => {
        if (acceptSnapshot)
          setStatus({ state: 'unavailable', message: 'Could not reach Electron.' })
      }
    )
    return () => {
      acceptSnapshot = false
      unsubscribe()
    }
  }, [])

  return status
}
