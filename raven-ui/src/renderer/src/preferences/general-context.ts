import { createContext, useContext, type ContextType } from 'react'
import {
  defaultGeneralPreferences,
  type GeneralPreferences,
  type GeneralSnapshot
} from '../../../shared/general'

export const GeneralContext = createContext<{
  preferences: GeneralPreferences
  initial?: GeneralSnapshot
  update: (value: GeneralPreferences) => Promise<void>
}>({
  preferences: defaultGeneralPreferences,
  update: async () => {
    throw new Error('Preferences are unavailable.')
  }
})
export const useGeneralPreferences = (): ContextType<typeof GeneralContext> =>
  useContext(GeneralContext)
