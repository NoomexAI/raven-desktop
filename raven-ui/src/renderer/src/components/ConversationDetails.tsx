import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { Conversation } from '../../../shared/backend'
import { useConversationAccess } from '../backend/useConversationAccess'
import { useConversationCounts } from '../backend/useConversationCounts'
import { formatResourceDate } from './resourceDate'
import { UiIcon } from './UiIcon'
import './conversation-details.css'

const detailIcons = {
  created:
    'M5 5h10a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5ZM7 3v4M13 3v4M3.5 9h13',
  activities: 'm3 5 1.5 1.5L7 4M10 5h7m-14 5 1.5 1.5L7 9m3 1h7m-14 5 1.5 1.5L7 14m3 1h7',
  turns: 'M4 5h10l-3-3M14 5l-3 3M16 15H6l3 3M6 15l3-3',
  scope: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M7 10h6M10 7v6',
  library: 'M3 4h3v12H3z M8.5 4h3v12h-3z M13.5 5l2.7-.8 3 11.2-2.7.8z',
  file: 'M5 2h6l4 4v12H5zM11 2v5h4'
} as const

function DetailIcon({ kind }: { kind: keyof typeof detailIcons }): React.JSX.Element {
  return (
    <svg
      className="conversation-details__field-icon"
      width="14"
      height="14"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={detailIcons[kind]} />
    </svg>
  )
}

export function ConversationDetails({
  conversation,
  recent,
  connected,
  refreshKey,
  onResume
}: {
  conversation?: Conversation
  recent?: Conversation
  connected: boolean
  refreshKey?: string
  onResume: (conversation: Conversation) => void
}): React.JSX.Element {
  const [scopeOpen, setScopeOpen] = useState(false)
  const scopeId = useId()
  const selected = conversation ?? recent
  const [showTotalsFor, setShowTotalsFor] = useState<string>()
  const showTotals = !!selected && showTotalsFor === selected.conversation_id
  const { counts, error, loading } = useConversationCounts(
    showTotals ? selected?.conversation_id : undefined,
    connected,
    refreshKey
  )
  const access = useConversationAccess(selected ? [selected.conversation_id] : [], connected)
  const readOnly = selected && access.get(selected.conversation_id)?.access?.readOnly

  const card = useRef<HTMLElement>(null)
  const scopeList = useRef<HTMLUListElement>(null)
  useLayoutEffect(() => {
    const details = card.current
    const list = scopeList.current
    const first = list?.firstElementChild
    if (!details || !list || !first) return
    const last = list.children[1] ?? first

    function measure(): void {
      if (!details!.getClientRects().length) return
      const cardHeight = details!.getBoundingClientRect().height
      const listHeight = list!.getBoundingClientRect().height
      const rowsHeight = last.getBoundingClientRect().bottom - first!.getBoundingClientRect().top
      const minimum = Math.ceil(cardHeight - listHeight + rowsHeight)
      const height = `${minimum}px`
      if (details!.style.getPropertyValue('--conversation-details-scope-floor') !== height)
        details!.style.setProperty('--conversation-details-scope-floor', height)
    }

    const resize = new ResizeObserver(measure)
    resize.observe(first)
    if (last !== first) resize.observe(last)
    for (const section of details.children) {
      if (section !== list.parentElement) resize.observe(section)
    }
    measure()
    return () => {
      resize.disconnect()
      details.style.removeProperty('--conversation-details-scope-floor')
    }
  }, [connected, scopeOpen, selected, showTotals])

  return (
    <section ref={card} className="conversation-details" aria-label="Conversation details">
      <div className="conversation-details__eyebrow">
        <span>{conversation ? 'Active conversation' : 'Continue working'}</span>
        {readOnly && <span className="conversation-details__read-only">Read-only</span>}
        {selected && !conversation && (
          <button
            type="button"
            className="icon-button conversation-details__resume"
            aria-label="Resume in the tab"
            data-tooltip="Resume in the tab"
            disabled={!connected}
            onClick={() => onResume(selected)}
          >
            <UiIcon name="open" />
          </button>
        )}
      </div>
      {selected ? (
        <>
          <div className="conversation-details__identity">
            <svg
              className="conversation-details__icon"
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 4h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8l-4 3v-3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M6.5 8h7 M6.5 11h5" />
            </svg>
            <h3
              className="conversation-details__title"
              data-tooltip={selected.title || 'Untitled conversation'}
            >
              {selected.title || 'Untitled conversation'}
            </h3>
          </div>
          {!showTotals && connected && (
            <button
              type="button"
              className="conversation-details__totals"
              onClick={() => setShowTotalsFor(selected.conversation_id)}
            >
              Load activity totals
            </button>
          )}
          <div className="conversation-details__metadata">
            <div className="conversation-details__property">
              <span className="conversation-details__label">
                <DetailIcon kind="created" />
                Created
              </span>
              <span>{formatResourceDate(selected.created_at)}</span>
            </div>
            <div
              className="conversation-details__property conversation-details__property--count"
              data-tooltip="Manual activities included in committed agent turns. Pending activities are excluded."
            >
              <span className="conversation-details__label">
                <DetailIcon kind="activities" />
                Committed manual activities
              </span>
              <span data-tooltip={error}>
                {loading ? '…' : (counts?.committedActivities ?? '—')}
              </span>
            </div>
            <div className="conversation-details__property conversation-details__property--count">
              <span className="conversation-details__label">
                <DetailIcon kind="turns" />
                Committed turns
              </span>
              <span data-tooltip={error}>{loading ? '…' : (counts?.turns ?? '—')}</span>
            </div>
          </div>
          <div
            className="conversation-details__property conversation-details__property--scope"
            data-open={scopeOpen}
          >
            <button
              className="conversation-details__label conversation-details__scope-toggle"
              type="button"
              aria-expanded={scopeOpen}
              aria-controls={scopeId}
              onClick={() => setScopeOpen((open) => !open)}
            >
              <DetailIcon kind="scope" />
              Scope
              <svg
                width="8"
                height="14"
                viewBox="4 1 8 14"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                aria-hidden="true"
              >
                <path d={scopeOpen ? 'm4 6 4 4 4-4' : 'm8 4 4 4-4 4'} />
              </svg>
            </button>
            {scopeOpen && (
              <ul
                id={scopeId}
                ref={scopeList}
                className="conversation-details__scope"
                aria-label="Conversation scope"
                tabIndex={0}
              >
                {selected.scope.selections.length ? (
                  selected.scope.selections.map((item, index) => (
                    <li key={index}>
                      <DetailIcon kind={item.file_name || item.file_id ? 'file' : 'library'} />
                      <span>
                        {item.knowledge_name}
                        {(item.file_name || item.file_id) && ` / ${item.file_name ?? item.file_id}`}
                      </span>
                    </li>
                  ))
                ) : (
                  <li>
                    <DetailIcon kind="library" />
                    <span>Entire knowledge base</span>
                  </li>
                )}
              </ul>
            )}
          </div>
        </>
      ) : (
        <p className="conversation-details__empty">
          Your conversation details will appear here when you open one.
        </p>
      )}
    </section>
  )
}
