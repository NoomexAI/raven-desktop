import { useEffect, useRef, useState } from 'react'
import { recordNavigation, type NavigationHistory } from '../workspace/navigation-history'
import {
  browseLocationKey,
  browseSnapshot,
  loadBrowseData,
  type BrowseLocation,
  type BrowseSnapshot
} from '../workspace/navigation-browser'
import { errorMessage } from './errorMessage'
import type { NavigationSearch } from '../workspace/navigation-search'

type NavigationBrowser = {
  snapshot: BrowseSnapshot
  loading: boolean
  loadingMore: boolean
  canGoBack: boolean
  canGoForward: boolean
  navigate: (location: BrowseLocation) => void
  goBack: () => void
  goForward: () => void
  toggleFile: (id: string) => void
  setSearch: (search: NavigationSearch) => void
  refresh: () => void
  loadMore: () => Promise<void>
}

export function useNavigationBrowser(connected: boolean): NavigationBrowser {
  const [history, setHistory] = useState<NavigationHistory<BrowseSnapshot>>({
    entries: [
      {
        location: { kind: 'knowledges' },
        expandedFiles: [],
        error: '',
        search: { query: '', field: 'all' }
      }
    ],
    index: 0
  })
  const [loadingMore, setLoadingMore] = useState(false)
  const generation = useRef(0)
  const snapshot = history.entries[history.index]

  useEffect(
    () => () => {
      generation.current++
    },
    []
  )
  useEffect(() => {
    if (!connected || snapshot.data || snapshot.error) return
    let current = true
    const requestId = generation.current
    void loadBrowseData(window.api, snapshot.location).then(
      (data) => {
        if (current && generation.current === requestId)
          setHistory((state) => ({
            ...state,
            entries: state.entries.map((entry, index) =>
              index === state.index ? { ...entry, data, error: '' } : entry
            )
          }))
      },
      (failure) => {
        if (current && generation.current === requestId)
          setHistory((state) => ({
            ...state,
            entries: state.entries.map((entry, index) =>
              index === state.index ? { ...entry, error: errorMessage(failure) } : entry
            )
          }))
      }
    )
    return () => {
      current = false
    }
  }, [connected, snapshot.location, snapshot.data, snapshot.error])

  function invalidate(): void {
    generation.current++
    setLoadingMore(false)
  }
  function navigate(location: BrowseLocation): void {
    if (browseLocationKey(location) === browseLocationKey(snapshot.location)) return
    invalidate()
    setHistory((state) =>
      recordNavigation(
        state,
        browseSnapshot(state, location),
        (a, b) => browseLocationKey(a.location) === browseLocationKey(b.location)
      )
    )
  }
  function travel(direction: number): void {
    const index = history.index + direction
    if (!history.entries[index]) return
    invalidate()
    setHistory({ ...history, index })
  }
  function toggleFile(id: string): void {
    setHistory((state) => ({
      ...state,
      entries: state.entries.map((entry, index) =>
        index === state.index
          ? {
              ...entry,
              expandedFiles: entry.expandedFiles.includes(id)
                ? entry.expandedFiles.filter((value) => value !== id)
                : [...entry.expandedFiles, id]
            }
          : entry
      )
    }))
  }
  function refresh(): void {
    invalidate()
    setHistory((state) => ({
      ...state,
      entries: state.entries.map((entry, index) =>
        index === state.index ? { ...entry, data: undefined, error: '' } : entry
      )
    }))
  }
  async function loadMore(): Promise<void> {
    if (!connected || loadingMore || !snapshot.data || snapshot.data.page.next_cursor === null)
      return
    const requestId = ++generation.current
    setLoadingMore(true)
    try {
      const data = await loadBrowseData(window.api, snapshot.location, snapshot.data)
      if (generation.current === requestId)
        setHistory((state) => ({
          ...state,
          entries: state.entries.map((entry, index) =>
            index === state.index ? { ...entry, data, error: '' } : entry
          )
        }))
    } catch (failure) {
      if (generation.current === requestId)
        setHistory((state) => ({
          ...state,
          entries: state.entries.map((entry, index) =>
            index === state.index ? { ...entry, error: errorMessage(failure) } : entry
          )
        }))
    } finally {
      if (generation.current === requestId) setLoadingMore(false)
    }
  }

  return {
    snapshot,
    loading: connected && !snapshot.data && !snapshot.error,
    loadingMore,
    canGoBack: history.index > 0,
    canGoForward: history.index < history.entries.length - 1,
    navigate,
    goBack: () => travel(-1),
    goForward: () => travel(1),
    toggleFile,
    setSearch: (search) =>
      setHistory((state) => ({
        ...state,
        entries: state.entries.map((entry, index) =>
          index === state.index ? { ...entry, search } : entry
        )
      })),
    refresh,
    loadMore
  }
}
