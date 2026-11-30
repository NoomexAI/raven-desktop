import { useState, type ReactNode } from 'react'
import type { ViewerDocument } from '../workspace/viewer'
import { SearchHighlightContentContext } from '../workspace/search-highlight-context'
import { ActivityIcon } from './ActivityIcon'
import { OpenInViewerButton } from './OpenInViewerButton'
import { SearchHighlight } from './SearchHighlight'
import './result-panel.css'
import { useTimelineDisclosure } from '../workspace/timeline-view'

export function ResultPanel({
  contextTitle,
  children,
  viewer,
  embedded = false,
  collapsible = false,
  defaultOpen = true,
  lazy = false,
  onExpandedChange
}: {
  contextTitle?: string
  children: ReactNode
  viewer?: ViewerDocument
  embedded?: boolean
  collapsible?: boolean
  defaultOpen?: boolean
  lazy?: boolean
  onExpandedChange?: (open: boolean) => void
}): React.JSX.Element {
  const [activated, setActivated] = useState(defaultOpen || !collapsible)
  const [expanded, setExpanded] = useTimelineDisclosure(defaultOpen)
  const heading = (
    <>
      <ActivityIcon kind="result" />
      <strong className="single-line-title" data-tooltip={contextTitle ?? 'Result'}>
        <SearchHighlight text={contextTitle ?? 'Result'} />
      </strong>
    </>
  )
  const content = (
    <div className="result-panel__body" data-select-all-scope>
      {viewer && (
        <div className="activity-result-tree__box-actions">
          <OpenInViewerButton document={viewer} />
        </div>
      )}
      {children}
    </div>
  )
  return (
    <SearchHighlightContentContext.Provider value="result">
      <div className="result-group">
        {embedded ? (
          content
        ) : collapsible ? (
          <details
            className="result-panel activity-result-tree--root"
            open={expanded}
            onToggle={(event) => {
              if (event.target !== event.currentTarget) return
              setExpanded(event.currentTarget.open)
              if (event.currentTarget.open) setActivated(true)
              onExpandedChange?.(event.currentTarget.open)
            }}
          >
            <summary className="result-panel__header">{heading}</summary>
            {(!lazy || activated || expanded) && content}
          </details>
        ) : (
          <section className="result-panel activity-result-tree--root">
            <header className="result-panel__header">{heading}</header>
            {content}
          </section>
        )}
      </div>
    </SearchHighlightContentContext.Provider>
  )
}
