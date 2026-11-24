import { createContext, useContext, useCallback } from 'react'
import type { ToolTabState, SavedToolForm } from '../../../shared/tool-state'

export const ToolStateContext = createContext<{
  state: ToolTabState
  update: (patch: Partial<ToolTabState>) => void
}>({ state: {}, update: () => undefined })
export function useToolState(): {
  state: ToolTabState
  update: (patch: Partial<ToolTabState>) => void
  updateForm: (patch: Partial<SavedToolForm>) => void
} {
  const context = useContext(ToolStateContext)
  const {
    update,
    state: { form }
  } = context
  const updateForm = useCallback(
    (patch: Partial<SavedToolForm>) => update({ form: { ...form, ...patch } }),
    [update, form]
  )
  return {
    ...context,
    updateForm
  }
}
