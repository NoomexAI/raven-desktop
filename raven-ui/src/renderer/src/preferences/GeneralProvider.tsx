import { useEffect, useState, type ReactNode } from 'react'
import { defaultGeneralPreferences, type GeneralSnapshot } from '../../../shared/general'
import { GeneralContext } from './general-context'

export function GeneralProvider({
  initial,
  children
}: {
  initial?: GeneralSnapshot
  children: ReactNode
}): React.JSX.Element {
  const [preferences, setPreferences] = useState(initial?.preferences ?? defaultGeneralPreferences)
  useEffect(() => window.api.onGeneralChanged(setPreferences), [])
  return (
    <GeneralContext.Provider
      value={{
        preferences,
        initial,
        update: async (next) => {
          setPreferences(await window.api.updateGeneral(next))
        }
      }}
    >
      {children}
    </GeneralContext.Provider>
  )
}
