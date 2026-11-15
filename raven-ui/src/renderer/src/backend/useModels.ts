import { useEffect, useState } from 'react'
import type { ModelPair, ModelStatus } from '../../../shared/backend'
import { errorMessage } from './errorMessage'

export interface ModelConfiguration {
  status?: ModelStatus
  checking: boolean
  applying: boolean
  error: string
  refresh(): Promise<void>
  apply(pair: ModelPair): Promise<void>
}

export function useModels(connected: boolean): ModelConfiguration {
  const [status, setStatus] = useState<ModelStatus>()
  const [checking, setChecking] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!connected) return
    let active = true
    void window.api.getModelStatus().then(
      (result) => {
        if (active) setStatus(result)
      },
      (failure) => {
        if (active) setError(errorMessage(failure))
      }
    )
    return () => {
      active = false
    }
  }, [connected])

  async function refresh(): Promise<void> {
    setChecking(true)
    setError('')
    try {
      setStatus(await window.api.getModelStatus())
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setChecking(false)
    }
  }

  async function apply(pair: ModelPair): Promise<void> {
    setApplying(true)
    setError('')
    try {
      setStatus(await window.api.configureModels(pair))
    } catch (failure) {
      setError(errorMessage(failure))
      const current = await window.api.getModelStatus().catch(() => undefined)
      if (current) setStatus(current)
    } finally {
      setApplying(false)
    }
  }

  return { status: connected ? status : undefined, checking, applying, error, refresh, apply }
}
