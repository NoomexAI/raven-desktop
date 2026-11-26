import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import type { ActivityRun } from '../../../shared/activities'
import type { AgentRun } from '../../../shared/agent'
import type { ActivityNotebookLayout } from '../../../shared/activity-notebook'
import { errorMessage } from '../backend/errorMessage'
import type { ActivityEditorBlock } from './activity-editor'
import type { ActivityExpansion } from './activity-view'
import {
  anchorAgentNotes,
  restoreNotebookBlocks,
  saveNotebookLayout
} from './activity-notebook-layout'

type NotebookState = {
  blocks: ActivityEditorBlock[]
  setBlocks: Dispatch<SetStateAction<ActivityEditorBlock[]>>
  compactView: boolean
  setCompactView: Dispatch<SetStateAction<boolean>>
  expansion?: ActivityExpansion
  setExpansion: Dispatch<SetStateAction<ActivityExpansion | undefined>>
  headerExpansion: ActivityExpansion
  setHeaderExpansion: Dispatch<SetStateAction<ActivityExpansion>>
  ready: boolean
  loadError: string
  saveError: string
  retryLoad: () => void
  retrySave: () => void
}

export function useActivityNotebookState(
  conversationId: string,
  runs: ActivityRun[],
  agentRuns: AgentRun[] = []
): NotebookState {
  const [blocks, setBlocks] = useState<ActivityEditorBlock[]>([])
  const [compactView, setCompactView] = useState(true)
  const [expansion, setExpansion] = useState<ActivityExpansion>()
  const [headerExpansion, setHeaderExpansion] = useState<ActivityExpansion>({
    expanded: true,
    revision: 0
  })
  const [loaded, setLoaded] = useState('')
  const [lastSaved, setLastSaved] = useState('')
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [loadRetry, setLoadRetry] = useState(0)
  const [saveRetry, setSaveRetry] = useState(0)
  const [openedAt] = useState(() => Date.now())
  const seenAgentRuns = useRef(new Set<string>())

  useEffect(() => {
    let current = true
    void window.api.getActivityNotebook(conversationId).then(
      (layout) => {
        if (!current) return
        setBlocks(restoreNotebookBlocks(layout))
        setCompactView(layout.view.compact)
        setExpansion(
          layout.view.allExpanded === undefined
            ? undefined
            : { expanded: layout.view.allExpanded, revision: 0 }
        )
        setHeaderExpansion({ expanded: layout.view.headersExpanded, revision: 0 })
        setLastSaved(JSON.stringify(layout))
        setLoadError('')
        setLoaded(conversationId)
      },
      (error) => {
        if (current) setLoadError(errorMessage(error))
      }
    )
    return () => {
      current = false
    }
  }, [conversationId, loadRetry])

  const ready = loaded === conversationId
  useLayoutEffect(() => {
    if (!ready) return
    const fresh = agentRuns.filter((run) => !seenAgentRuns.current.has(run.id))
    for (const run of fresh) seenAgentRuns.current.add(run.id)
    const startedHere = fresh.filter((run) => Date.parse(run.startedAt ?? '') >= openedAt)
    if (startedHere.length) setBlocks((previous) => anchorAgentNotes(previous, startedHere))
  }, [ready, agentRuns, openedAt])

  const view: ActivityNotebookLayout['view'] = {
    ...(expansion ? { allExpanded: expansion.expanded } : {}),
    headersExpanded: headerExpansion.expanded,
    compact: compactView
  }
  const serialized = JSON.stringify(saveNotebookLayout(blocks, runs, view, agentRuns))
  useEffect(() => {
    if (!ready || lastSaved === serialized) return
    let current = true
    // Save immediately: there is no debounce window that can lose the last line break on close.
    void window.api.saveActivityNotebook(conversationId, JSON.parse(serialized)).then(
      () => {
        if (!current) return
        setLastSaved(serialized)
        setSaveError('')
      },
      (error) => {
        if (current) setSaveError(errorMessage(error))
      }
    )
    return () => {
      current = false
    }
  }, [conversationId, ready, lastSaved, serialized, saveRetry])

  return {
    blocks,
    setBlocks,
    compactView,
    setCompactView,
    expansion,
    setExpansion,
    headerExpansion,
    setHeaderExpansion,
    ready,
    loadError,
    saveError,
    retryLoad: () => setLoadRetry((value) => value + 1),
    retrySave: () => setSaveRetry((value) => value + 1)
  }
}
