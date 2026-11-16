import { useEffect, useState } from 'react'
import {
  taskIsActive,
  type ModelPair,
  type ModelStatus,
  type QuickAccessTask
} from '../../../shared/backend'
import { errorMessage } from './errorMessage'
import { useQuickAccessTasks } from './useQuickAccessTasks'

export interface ModelConfiguration {
  status?: ModelStatus
  checking: boolean
  applying: boolean
  error: string
  task?: QuickAccessTask
  refresh(): Promise<void>
  apply(pair: ModelPair): Promise<void>
}

export function useModels(connected: boolean): ModelConfiguration {
  const [status, setStatus] = useState<ModelStatus>()
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const task = useQuickAccessTasks().models
  const applying = taskIsActive(task)

  useEffect(() => {
    if (!connected || applying) return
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
  }, [connected, applying, task?.status])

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
    setError('')
    try {
      await window.api.configureModels(pair)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return {
    status: connected ? status : undefined,
    checking,
    applying,
    error: error || task?.error || '',
    task,
    refresh,
    apply
  }
}
