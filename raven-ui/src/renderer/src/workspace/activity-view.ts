import {
  createContext,
  useCallback,
  useContext,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'

export type ActivityExpansion = { expanded: boolean; revision: number }
export const ActivityExpansionContext = createContext<ActivityExpansion | undefined>(undefined)
export const ActivityHeaderExpansionContext = createContext<ActivityExpansion | undefined>(
  undefined
)

// A command changes every disclosure once; individual toggles remain independent afterwards.
// Lazy result children inherit the latest command, while new drafts still start expanded.
export function useActivityDisclosure(
  initialOpen: boolean,
  inheritCommand = true,
  level: 'content' | 'header' = 'content'
): readonly [boolean, Dispatch<SetStateAction<boolean>>] {
  const allCommand = useContext(ActivityExpansionContext)
  const headerCommand = useContext(ActivityHeaderExpansionContext)
  const command = level === 'header' ? (headerCommand ?? allCommand) : allCommand
  const [state, setState] = useState({
    command,
    expanded: inheritCommand ? (command?.expanded ?? initialOpen) : initialOpen
  })
  if (state.command !== command) {
    setState({ command, expanded: command?.expanded ?? state.expanded })
  }
  const setExpanded = useCallback<Dispatch<SetStateAction<boolean>>>((value) => {
    setState((previous) => ({
      ...previous,
      expanded: typeof value === 'function' ? value(previous.expanded) : value
    }))
  }, [])
  return [state.expanded, setExpanded]
}
