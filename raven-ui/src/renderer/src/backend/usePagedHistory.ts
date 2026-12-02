import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { historyPageSize } from '../../../shared/pagination'
import { errorMessage } from './errorMessage'

type Page<T> = { items: T[]; next_cursor: number | null }
type History<T> = Page<T> & { id: string; key: string; error?: string }

function verifyCursor(next: number | null, after?: number): void {
  if (
    next !== null &&
    (!Number.isSafeInteger(next) || next <= 0 || (after !== undefined && next >= after))
  )
    throw new Error('RAVEN returned an invalid descending history cursor.')
}

export function usePagedHistory<T>(
  conversationId: string | undefined,
  connected: boolean,
  revision: string,
  read: (id: string, after?: number) => Promise<Page<T>>,
  identify: (item: T) => string,
  readAll = false
): {
  items: T[]
  loading: boolean
  loadingOlder: boolean
  hasOlder: boolean
  error: string
  refresh: () => void
  loadOlder: () => Promise<boolean>
} {
  const [history, setHistory] = useState<History<T>>()
  const [retry, setRetry] = useState(0)
  const [olderKey, setOlderKey] = useState<string>()
  const session = useRef<symbol>(undefined)
  const pendingOlder = useRef<symbol>(undefined)
  const key = JSON.stringify([conversationId, connected, revision, retry])
  const current = history?.id === conversationId ? history : undefined
  const loading = Boolean(conversationId && connected && current?.key !== key)
  const loadingOlder = olderKey === key
  const cursor = current?.next_cursor
  const error = current?.error ?? ''
  const hasOlder = connected && cursor !== undefined && cursor !== null

  const loadedWindow = useEffectEvent((id: string): T[] =>
    history?.id === id ? history.items : []
  )
  useEffect(() => {
    if (!conversationId || !connected) return
    const request = Symbol()
    session.current = request
    const previous = loadedWindow(conversationId)
    const oldest = previous.at(-1)
    const oldestId = oldest === undefined ? undefined : identify(oldest)
    const conversation = conversationId
    async function reload(): Promise<void> {
      const items: T[] = []
      let after: number | undefined
      for (;;) {
        const page = await read(conversation, after)
        if (session.current !== request) return
        verifyCursor(page.next_cursor, after)
        items.push(...page.items)
        if (
          page.next_cursor === null ||
          oldestId === undefined ||
          page.items.some((item) => identify(item) === oldestId) ||
          items.length >= previous.length + historyPageSize
        ) {
          setHistory({ id: conversation, key, items, next_cursor: page.next_cursor })
          return
        }
        after = page.next_cursor
      }
    }

    void reload().catch((failure) => {
      if (session.current !== request) return
      setHistory((previous) => ({
        items: previous?.id === conversationId ? previous.items : [],
        next_cursor: previous?.id === conversationId ? previous.next_cursor : null,
        id: conversationId,
        key,
        error: errorMessage(failure)
      }))
    })
    return () => {
      if (session.current === request) session.current = undefined
    }
  }, [connected, conversationId, identify, key, read])

  const loadOlder = useCallback(async (): Promise<boolean> => {
    const request = session.current
    if (
      !conversationId ||
      !hasOlder ||
      loading ||
      error ||
      !request ||
      pendingOlder.current === request
    )
      return false
    pendingOlder.current = request
    setOlderKey(key)
    try {
      const page = await read(conversationId, cursor!)
      if (session.current !== request) return false
      verifyCursor(page.next_cursor, cursor)
      setHistory((previous) => {
        if (previous?.key !== key) return previous
        const seen = new Set(previous.items.map(identify))
        const items = page.items.filter((item) => !seen.has(identify(item)))
        return { ...previous, items: [...previous.items, ...items], next_cursor: page.next_cursor }
      })
      return true
    } catch (failure) {
      if (session.current === request)
        setHistory((previous) =>
          previous?.key === key ? { ...previous, error: errorMessage(failure) } : previous
        )
      return false
    } finally {
      if (pendingOlder.current === request) pendingOlder.current = undefined
      setOlderKey((previous) => (previous === key ? undefined : previous))
    }
  }, [conversationId, cursor, error, hasOlder, identify, key, loading, read])

  useEffect(() => {
    if (readAll && !loadingOlder) void loadOlder()
  }, [loadOlder, loadingOlder, readAll])

  return {
    items: current?.items ?? [],
    loading,
    loadingOlder,
    hasOlder,
    error,
    refresh: () => setRetry((value) => value + 1),
    loadOlder
  }
}
