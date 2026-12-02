import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { errorMessage } from '../backend/errorMessage'
import { SearchFieldFilter, type SearchFieldFilterValue } from './SearchFieldFilter'
import type { InvestigationCreation } from './InvestigationCreationDialog'
import { useConversationAccess } from '../backend/useConversationAccess'
import { isEditMenuTarget } from './edit-menu-target'

type SearchField = Exclude<SearchFieldFilterValue, 'all' | 'readOnly'>
export type ResourceSearchTerms = Record<SearchField, readonly string[]>

export type ResourcePage<T> = { items: T[]; more?: () => Promise<ResourcePage<T>> }

type ResourcePanelProps<T> = {
  refreshKey?: string
  title: string
  resource: string
  connected: boolean
  scrollContent?: boolean
  searchAll?: boolean
  onScrollBackToTop?: () => void
  list: (searching: boolean) => Promise<T[] | ResourcePage<T>>
  creation?: InvestigationCreation
  onCreate: () => void
  identify: (item: T) => string
  searchFields: (item: T) => Partial<Record<SearchField, string>>
  renderOverview?: (items: T[]) => ReactNode
  renderList: (state: {
    items: T[]
    searchTerms: ResourceSearchTerms
    selection: string | undefined
    select: (id: string | undefined) => void
    replaceItem: (item: T) => void
    removeItem: (id: string) => void
    revision: number
    loadMore?: (onLoaded: () => void) => void
    loadingMore: boolean
  }) => ReactNode
}

export function ResourcePanel<T>({
  refreshKey,
  title,
  resource,
  connected,
  scrollContent = false,
  searchAll = false,
  onScrollBackToTop,
  list,
  creation,
  onCreate,
  identify,
  searchFields,
  renderOverview,
  renderList
}: ResourcePanelProps<T>): React.JSX.Element {
  const [items, setItems] = useState<T[]>([])
  const [selection, setSelection] = useState(creation?.id)
  const [previousCreation, setPreviousCreation] = useState(creation)
  const [revision, setRevision] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [more, setMore] = useState<ResourcePage<T>['more']>()
  const [pageRequest, setPageRequest] = useState<{ key: string; onLoaded: () => void }>()
  const [listError, setListError] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchField, setSearchField] = useState<SearchFieldFilterValue>('all')
  const searchId = useId()
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  if (creation !== previousCreation) {
    setPreviousCreation(creation)
    if (creation) {
      setSelection(creation.id)
      setQuery('')
      setSearchField('all')
      setSearchOpen(false)
    }
  }
  const readOnlyFilter = resource === 'conversation' && searchField === 'readOnly'
  const accessStates = useConversationAccess(
    readOnlyFilter ? items.map(identify) : [],
    connected && readOnlyFilter,
    `${refreshKey ?? ''}:${revision}`
  )
  const checkingAccess =
    connected && readOnlyFilter && items.some((item) => !accessStates.has(identify(item)))
  const accessError =
    readOnlyFilter && items.some((item) => accessStates.get(identify(item))?.error)
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const searchCatalog = searchAll && (terms.length > 0 || readOnlyFilter)
  const listKey = JSON.stringify([revision, refreshKey, creation?.id, searchCatalog])
  const loading = connected && loadedKey !== listKey
  const loadingMore = connected && !loading && pageRequest?.key === listKey
  const visibleItems = items.filter((item) => {
    if (readOnlyFilter && (!connected || !accessStates.get(identify(item))?.access?.readOnly))
      return false
    if (!terms.length) return true
    const fields = searchFields(item)
    const text = (
      searchField === 'all' || searchField === 'readOnly'
        ? Object.values(fields).join(' ')
        : (fields[searchField] ?? '')
    ).toLocaleLowerCase()
    return terms.every((term) => text.includes(term))
  })

  function updateQuery(value: string): void {
    setQuery(value)
    if (contentRef.current) contentRef.current.scrollTop = 0
    onScrollBackToTop?.()
  }

  useEffect(() => {
    if (!searchOpen) return

    function dismissSearch(event: Event): void {
      const target = event.target
      if (
        target instanceof Node &&
        !isEditMenuTarget(target) &&
        !searchRef.current?.contains(target) &&
        !searchButtonRef.current?.contains(target)
      ) {
        setQuery('')
        setSearchOpen(false)
      }
    }

    document.addEventListener('pointerdown', dismissSearch, true)
    document.addEventListener('focusin', dismissSearch)
    return () => {
      document.removeEventListener('pointerdown', dismissSearch, true)
      document.removeEventListener('focusin', dismissSearch)
    }
  }, [searchOpen])

  useEffect(() => {
    if (!connected) return
    let cancelled = false
    void list(searchCatalog).then(
      (result) => {
        if (cancelled) return
        const page: ResourcePage<T> = Array.isArray(result) ? { items: result } : result
        setItems(page.items)
        setMore(() => page.more)
        setPageRequest(undefined)
        setListError('')
        setLoadedKey(listKey)
      },
      (error) => {
        if (cancelled) return
        setMore(undefined)
        setPageRequest(undefined)
        setListError(errorMessage(error))
        setLoadedKey(listKey)
      }
    )
    return () => {
      cancelled = true
    }
  }, [connected, list, listKey, searchCatalog])

  const appendPage = useEffectEvent((items: T[]) => {
    setItems((previous) => {
      const known = new Set(previous.map(identify))
      return [...previous, ...items.filter((item) => !known.has(identify(item)))]
    })
  })
  useEffect(() => {
    if (!loadingMore || !more || !pageRequest) return
    let cancelled = false
    void more().then(
      (page) => {
        if (cancelled) return
        appendPage(page.items)
        setMore(() => page.more)
        setPageRequest(undefined)
        setListError('')
        pageRequest.onLoaded()
      },
      (error) => {
        if (cancelled) return
        setPageRequest(undefined)
        setListError(errorMessage(error))
      }
    )
    return () => {
      cancelled = true
    }
  }, [loadingMore, more, pageRequest])

  function loadMore(onLoaded: () => void): void {
    setPageRequest((current) => (current?.key === listKey ? current : { key: listKey, onLoaded }))
  }

  function refresh(): void {
    setListError('')
    setRevision((current) => current + 1)
  }

  return (
    <div className={scrollContent ? 'resource-panel resource-panel--scrollable' : 'resource-panel'}>
      <div className="resource-panel__header">
        <h2>{title}</h2>
        <button
          className="icon-button"
          type="button"
          aria-label={`New ${resource}`}
          aria-haspopup="dialog"
          data-tooltip={`New ${resource}`}
          disabled={!connected}
          onClick={onCreate}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M10 4v12M4 10h12" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        <button
          ref={searchButtonRef}
          className="icon-button"
          type="button"
          aria-label={`Search ${title === 'Library' ? 'knowledges' : 'conversations'}`}
          aria-expanded={searchOpen}
          data-find-toggle
          aria-controls={searchOpen ? searchId : undefined}
          data-tooltip={`Search ${title === 'Library' ? 'knowledges' : 'conversations'}`}
          onClick={() => {
            if (searchOpen) updateQuery('')
            setSearchOpen(!searchOpen)
          }}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="m12 12 4.5 4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button
          className="icon-button"
          type="button"
          aria-label={`Refresh ${title.toLowerCase()}`}
          data-tooltip={`Refresh ${title.toLowerCase()}`}
          disabled={!connected || loading}
          onClick={refresh}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path
              d="M16.5 8a6.8 6.8 0 1 0 .1 4M16.5 3.5V8H12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      {renderOverview?.(items)}
      {searchOpen && (
        <div className="resource-panel__search" id={searchId} ref={searchRef}>
          <div className="search-field">
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <circle cx="8.5" cy="8.5" r="5" />
              <path d="m12 12 4.5 4.5" />
            </svg>
            <input
              type="search"
              data-find-field
              aria-label={`Filter ${title === 'Library' ? 'knowledges' : 'conversations'}`}
              placeholder={title === 'Library' ? 'Name, summary, or date' : 'Title or date'}
              autoFocus
              value={query}
              onChange={(event) => updateQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.preventDefault()
                updateQuery('')
                setSearchOpen(false)
                searchButtonRef.current?.focus()
              }}
            />
            <SearchFieldFilter
              value={searchField}
              includeSummary={resource === 'knowledge'}
              includeReadOnly={resource === 'conversation'}
              onChange={(field) => {
                setSearchField(field)
                updateQuery(query)
              }}
            />
          </div>
        </div>
      )}
      <div
        ref={contentRef}
        className="resource-panel__content"
        onScroll={
          onScrollBackToTop &&
          ((event) => {
            if (event.currentTarget.scrollTop <= 1) onScrollBackToTop()
          })
        }
      >
        {creation?.notice && (
          <p className="resource-panel__message" role="status">
            {creation.notice}
          </p>
        )}
        {listError && (
          <p className="resource-panel__message" role="alert">
            {listError}
          </p>
        )}
        {connected && !listError && items.length === 0 && (
          <p className="resource-panel__message" role="status">
            {loading
              ? 'Loading…'
              : `No ${resource === 'knowledge' ? 'knowledges' : 'conversations'} yet.`}
          </p>
        )}
        {checkingAccess && (
          <p className="resource-panel__message" role="status">
            Checking conversation scopes…
          </p>
        )}
        {accessError && (
          <p className="resource-panel__message" role="alert">
            Could not check some conversation scopes. Refresh to try again.
          </p>
        )}
        {(terms.length > 0 || readOnlyFilter) &&
          !loading &&
          !checkingAccess &&
          !accessError &&
          !listError &&
          visibleItems.length === 0 &&
          items.length > 0 && (
            <p className="resource-panel__message" role="status">
              {readOnlyFilter && !terms.length ? 'No read-only conversations.' : 'No matches.'}
            </p>
          )}
        <div aria-busy={loading || checkingAccess}>
          {renderList({
            items: visibleItems,
            searchTerms: {
              title:
                searchField === 'all' || searchField === 'readOnly' || searchField === 'title'
                  ? terms
                  : [],
              summary: searchField === 'all' || searchField === 'summary' ? terms : [],
              createdAt:
                searchField === 'all' || searchField === 'readOnly' || searchField === 'createdAt'
                  ? terms
                  : []
            },
            selection,
            select: setSelection,
            replaceItem: (item) => {
              setItems((current) =>
                current.map((entry) => (identify(entry) === identify(item) ? item : entry))
              )
              refresh()
            },
            removeItem: (id) => {
              setItems((current) => current.filter((entry) => identify(entry) !== id))
              setSelection((current) => (current === id ? undefined : current))
              refresh()
            },
            revision,
            loadMore: connected && !loading && more ? loadMore : undefined,
            loadingMore
          })}
        </div>
      </div>
    </div>
  )
}
