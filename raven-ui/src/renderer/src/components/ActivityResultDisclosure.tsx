import { useState, type ReactNode } from 'react'
import type { ActivityKind } from '../../../shared/activities'
import './activity-result-tree.css'
import type { ViewerDocument } from '../workspace/viewer'
import { OpenInViewerButton } from './OpenInViewerButton'
import { SearchHighlight } from './SearchHighlight'
import { SearchHighlightContentContext } from '../workspace/search-highlight-context'

type ResultIcon = ActivityKind | 'references' | 'agent' | 'memory' | 'preference'

export function ActivityResultIcon({ kind }: { kind: ResultIcon }): React.JSX.Element {
  const paths: Record<ResultIcon, string> = {
    memory: 'M3 8a7 7 0 1 1 1 7 M3 3v5h5 M10 6v4l3 2',
    preference: 'M5 3h10v14l-5-3-5 3z M8 7h4 M8 10h3',
    agent: 'M3 4h14v10H9l-4 3v-3H3z M7 8h.01 M10 8h.01 M13 8h.01',
    references:
      'M8 12l4-4 M7 13l-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0 M13 7l1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0',
    list_knowledges: 'M3 4h4v12H3z M9 4h3v12H9z M14 5l2-.5 3 10.5-2 .5z',
    list_files: 'M5 2h6l4 4v12H5z M11 2v5h4',
    list_sections: 'M4 3h12v14H4z M7 7h6 M7 10h6 M7 13h4',
    retrieval: 'M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z M12 12l5 5',
    reconstruction: 'M4 3h8l4 4v10H4z M12 3v5h4 M7 11h6 M7 14h6'
  }
  return (
    <svg
      className="activity-result-tree__icon"
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  )
}

export function ActivityResultDisclosure({
  title,
  description,
  kind,
  root = false,
  children,
  actions,
  viewer,
  defaultOpen,
  lazy = false,
  onExpandedChange
}: {
  title: string
  description?: string
  kind: ResultIcon
  root?: boolean
  children: ReactNode
  actions?: ReactNode
  viewer?: ViewerDocument
  defaultOpen?: boolean
  lazy?: boolean
  onExpandedChange?: (expanded: boolean) => void
}): React.JSX.Element {
  const [activated, setActivated] = useState(defaultOpen ?? root)
  const content = (
    <>
      {viewer && (
        <div className="activity-result-tree__box-actions">
          <OpenInViewerButton document={viewer} />
        </div>
      )}
      {children}
    </>
  )
  return (
    <SearchHighlightContentContext.Provider value="result">
      <details
        className={`activity-result-tree${root ? ' activity-result-tree--root' : ''}`}
        open={defaultOpen ?? (root || undefined)}
        onToggle={(event) => {
          if (event.currentTarget.open) setActivated(true)
          onExpandedChange?.(event.currentTarget.open)
        }}
      >
        <summary
          className={`activity-result-tree__row${description ? ' activity-result-tree__row--described' : ''}`}
        >
          <ActivityResultIcon kind={kind} />
          <span className="activity-result-tree__title">
            <span>
              <SearchHighlight text={title} />
            </span>
            {description && (
              <small className="activity-result-tree__description">
                <SearchHighlight text={description} />
              </small>
            )}
          </span>
          {actions}
        </summary>
        {(!lazy || activated) &&
          (root ? (
            <div className="activity-result-tree__children">{content}</div>
          ) : (
            <div className="activity-result-tree__box-frame">
              <div className="activity-result-tree__box">{content}</div>
            </div>
          ))}
      </details>
    </SearchHighlightContentContext.Provider>
  )
}
