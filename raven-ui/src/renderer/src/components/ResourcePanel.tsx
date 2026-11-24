import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { errorMessage } from '../backend/errorMessage'
import { SearchFieldFilter, type SearchFieldFilterValue } from './SearchFieldFilter'
import { ResourceCreationDialog } from './ResourceCreationDialog'
import { useConversationAccess } from '../backend/useConversationAccess'

type SearchField = Exclude<SearchFieldFilterValue, 'all' | 'readOnly'>
export type ResourceSearchTerms = Record<SearchField, readonly string[]>

type ResourcePanelProps<T> = {
  refreshKey?: string
  title: string
  resource: string
  connected: boolean
  scrollContent?: boolean
  onScrollBackToTop?: () => void
  list: () => Promise<T[]>
  create: (form: FormData) => Promise<{ item: T; notice?: string }>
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
  }) => ReactNode
  fields: ReactNode
  createInDialog?: boolean
}

export function ResourcePanel<T>({
  refreshKey,
  title,
  resource,
  connected,
  scrollContent = false,
  onScrollBackToTop,
  list,
  create,
  identify,
  searchFields,
  renderOverview,
  renderList,
  fields,
  createInDialog = false
}: ResourcePanelProps<T>): React.JSX.Element {
  const [items, setItems] = useState<T[]>([])
  const [selection, setSelection] = useState<string>()
  const [revision, setRevision] = useState(0)
  const [loadedRevision, setLoadedRevision] = useState(-1)
  const [listError, setListError] = useState('')
  const [createError, setCreateError] = useState('')
  const [createNotice, setCreateNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchField, setSearchField] = useState<SearchFieldFilterValue>('all')
  const searchId = useId()
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const createButtonRef = useRef<HTMLButtonElement>(null)
  const loading = connected && revision !== loadedRevision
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
    if (formOpen) formRef.current?.querySelector<HTMLElement>('input, select')?.focus()
  }, [formOpen])

  useEffect(() => {
    if (!searchOpen) return

    function dismissSearch(event: Event): void {
      const target = event.target
      if (
        target instanceof Node &&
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
    if (!formOpen || creating || createInDialog) return

    function dismissOutside(event: Event): void {
      const target = event.target
      if (
        target instanceof Node &&
        !formRef.current?.contains(target) &&
        !createButtonRef.current?.contains(target)
      ) {
        setFormOpen(false)
      }
    }

    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('focusin', dismissOutside)
    }
  }, [formOpen, creating, createInDialog])

  useEffect(() => {
    if (!connected) return
    let cancelled = false
    void list().then(
      (result) => {
        if (cancelled) return
        setItems(result)
        setListError('')
        setLoadedRevision(revision)
      },
      (error) => {
        if (cancelled) return
        setListError(errorMessage(error))
        setLoadedRevision(revision)
      }
    )
    return () => {
      cancelled = true
    }
  }, [connected, list, revision, refreshKey])

  function refresh(): void {
    setListError('')
    setRevision((current) => current + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!connected || creating) return
    const formData = new FormData(event.currentTarget)
    setCreating(true)
    setCreateError('')
    setCreateNotice('')
    try {
      const { item, notice } = await create(formData)
      const id = identify(item)
      setItems((current) => [item, ...current.filter((entry) => identify(entry) !== id)])
      setSelection(id)
      setFormOpen(false)
      setCreateNotice(notice ?? '')
      refresh()
    } catch (error) {
      setCreateError(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className={scrollContent ? 'resource-panel resource-panel--scrollable' : 'resource-panel'}>
      <div className="resource-panel__header">
        <h2>{title}</h2>
        <button
          ref={createButtonRef}
          className="icon-button"
          type="button"
          aria-label={`New ${resource}`}
          aria-expanded={formOpen}
          data-tooltip={`New ${resource}`}
          disabled={!connected || creating}
          onClick={() => {
            setCreateError('')
            setFormOpen((open) => !open)
          }}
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
          disabled={!connected || loading || creating}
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
        {formOpen &&
          (createInDialog ? (
            <ResourceCreationDialog
              title={`Create ${resource}`}
              creating={creating}
              onClose={() => {
                setFormOpen(false)
                createButtonRef.current?.focus()
              }}
            >
              <form className="resource-panel__form" onSubmit={(event) => void submit(event)}>
                <fieldset disabled={creating || !connected}>
                  {fields}
                  <div className="resource-panel__form-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setFormOpen(false)
                        createButtonRef.current?.focus()
                      }}
                    >
                      Cancel
                    </button>
                    <button type="submit">{creating ? 'Creating…' : `Create ${resource}`}</button>
                  </div>
                </fieldset>
                {createError && <p role="alert">{createError}</p>}
              </form>
            </ResourceCreationDialog>
          ) : (
            <form
              ref={formRef}
              className="resource-panel__form"
              onSubmit={(event) => void submit(event)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || creating) return
                event.preventDefault()
                setFormOpen(false)
                createButtonRef.current?.focus()
              }}
            >
              <fieldset disabled={creating || !connected}>
                {fields}
                <div className="resource-panel__form-actions">
                  <button type="button" onClick={() => setFormOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit">{creating ? 'Creating…' : 'Create'}</button>
                </div>
              </fieldset>
              {createError && <p role="alert">{createError}</p>}
            </form>
          ))}
        {createNotice && (
          <p className="resource-panel__message" role="status">
            {createNotice}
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
            revision
          })}
        </div>
      </div>
    </div>
  )
}
