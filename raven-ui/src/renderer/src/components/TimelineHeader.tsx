import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Conversation } from '../../../shared/backend'
import type { TimelineSearch } from '../workspace/timeline-search'
import { TimelineScopeView } from './TimelineScopeView'
import { FieldFilterMenu } from './SearchFieldFilter'
import { isEditMenuTarget } from './edit-menu-target'

const options = [
  { value: 'all', label: 'All' },
  { value: 'manual', label: 'Manual activities', icon: 'M4 3h12v14H4zM7 7h6M7 10h6M7 13h4' },
  {
    value: 'agent',
    label: 'Agent messages',
    icon: 'M3 4h14v10H9l-4 3v-3H3zM7 8h.01M10 8h.01M13 8h.01'
  }
] as const

const searchOptions = [
  { value: 'all', label: 'All' },
  { value: 'name', label: 'Name', icon: 'M4.5 5h11M10 5v10M7.5 15h5' },
  { value: 'result', label: 'Result', icon: 'M4 3h12v14H4zM7 7h6M7 10h6M7 13h4' },
  { value: 'date', label: 'Date', icon: 'M5 5h10v11H5zM7 3v4M13 3v4M5 9h10' },
  { value: 'number', label: 'Activity number', icon: 'M8 3 6 17M14 3l-2 14M3 7h14M2 13h14' }
] as const

function SearchIcon(): React.JSX.Element {
  return (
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
  )
}

export function TimelineHeader({
  conversation,
  search,
  onSearchChange,
  agentBusy,
  children
}: {
  conversation: Conversation
  search: TimelineSearch
  onSearchChange: (search: TimelineSearch) => void
  agentBusy: boolean
  children?: ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const selectedField = search.field ?? 'all'
  const searchId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const searchField = useRef<HTMLDivElement>(null)
  const focusSearch = useCallback((field: HTMLInputElement | null) => {
    field?.focus({ preventScroll: true })
  }, [])
  function close(): void {
    onSearchChange({ ...search, query: '' })
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    function dismiss(event: Event): void {
      const target = event.target
      if (
        target instanceof Node &&
        !isEditMenuTarget(target) &&
        !searchField.current?.contains(target) &&
        !trigger.current?.contains(target)
      ) {
        onSearchChange({ ...search, query: '' })
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open, search, onSearchChange])
  return (
    <header className="timeline__header">
      <div className="timeline__heading">
        <h2
          className="single-line-title"
          data-tooltip={conversation.title || 'Untitled conversation'}
        >
          {conversation.title || 'Untitled conversation'}
        </h2>
        <div className="timeline__header-actions">
          <button
            ref={trigger}
            type="button"
            className="timeline__search-toggle"
            aria-label="Search activities"
            data-find-toggle
            data-tooltip="Search activities"
            aria-expanded={open}
            aria-controls={searchId}
            onClick={() => (open ? close() : setOpen(true))}
          >
            <SearchIcon />
          </button>
          <FieldFilterMenu
            value={search.kind}
            options={options}
            label="Filter activities"
            menuClassName="timeline__filter-menu"
            disabled={agentBusy}
            onChange={(kind) => onSearchChange({ ...search, kind })}
          />
          <TimelineScopeView scope={conversation.scope} />
        </div>
      </div>
      {open && (
        <div
          id={searchId}
          ref={searchField}
          className="timeline__search search-field"
          role="search"
          aria-label="Search activities"
        >
          <SearchIcon />
          <input
            ref={focusSearch}
            type="search"
            data-find-field
            aria-label="Search activities by name, result, date, or activity number"
            placeholder={
              selectedField === 'all'
                ? 'Name, result, date, or #activity'
                : selectedField === 'number'
                  ? 'Activity number, e.g. #2'
                  : `Search ${selectedField === 'name' ? 'names' : selectedField === 'result' ? 'results' : 'dates'}…`
            }
            value={search.query}
            onChange={(event) => onSearchChange({ ...search, query: event.currentTarget.value })}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                close()
              }
            }}
          />
          <FieldFilterMenu
            value={selectedField}
            options={searchOptions}
            label="Search field"
            menuClassName="timeline__filter-menu"
            onChange={(field) => onSearchChange({ ...search, field })}
          />
        </div>
      )}
      {children}
    </header>
  )
}
