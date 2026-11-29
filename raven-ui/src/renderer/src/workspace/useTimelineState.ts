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
import type { TimelineLayout } from '../../../shared/timeline'
import { errorMessage } from '../backend/errorMessage'
import type { TimelineEditorBlock } from './timeline-editor'
import type { TimelineExpansion } from './timeline-view'
import { saveTimelineLayoutSnapshot } from './timeline-saves'
import { anchorAgentNotes, restoreTimelineBlocks, saveTimelineLayout } from './timeline-layout'

type TimelineState = {
  blocks: TimelineEditorBlock[]
  setBlocks: Dispatch<SetStateAction<TimelineEditorBlock[]>>
  compactView: boolean
  setCompactView: Dispatch<SetStateAction<boolean>>
  expansion?: TimelineExpansion
  setExpansion: Dispatch<SetStateAction<TimelineExpansion | undefined>>
  headerExpansion: TimelineExpansion
  setHeaderExpansion: Dispatch<SetStateAction<TimelineExpansion>>
  ready: boolean
  loadError: string
  saveError: string
  retryLoad: () => void
  retrySave: () => void
}

export function useTimelineState(
  conversationId: string,
  runs: ActivityRun[],
  agentRuns: AgentRun[] = []
): TimelineState {
  const [blocks, setBlocks] = useState<TimelineEditorBlock[]>([])
  const [compactView, setCompactView] = useState(true)
  const [expansion, setExpansion] = useState<TimelineExpansion>()
  const [headerExpansion, setHeaderExpansion] = useState<TimelineExpansion>({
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
    void window.api.getTimeline(conversationId).then(
      (layout) => {
        if (!current) return
        setBlocks(restoreTimelineBlocks(layout))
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

  const view: TimelineLayout['view'] = {
    ...(expansion ? { allExpanded: expansion.expanded } : {}),
    headersExpanded: headerExpansion.expanded,
    compact: compactView
  }
  const serialized = JSON.stringify(saveTimelineLayout(blocks, runs, view, agentRuns))
  useLayoutEffect(() => {
    if (!ready || lastSaved === serialized) return
    let current = true
    // Save immediately: there is no debounce window that can lose the last line break on close.
    void saveTimelineLayoutSnapshot(conversationId, JSON.parse(serialized)).then(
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
