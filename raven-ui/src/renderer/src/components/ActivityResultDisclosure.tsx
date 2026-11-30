import { useState, type ReactNode } from 'react'
import { ActivityIcon, type ActivityIconKind } from './ActivityIcon'
import { ResultPanel } from './ResultPanel'
import './activity-result-tree.css'
import type { ViewerDocument } from '../workspace/viewer'
import { ResultDetailHeader } from './ResultDetailHeader'
import { SearchHighlight } from './SearchHighlight'
import { SearchHighlightContentContext } from '../workspace/search-highlight-context'
import { useTimelineDisclosure } from '../workspace/timeline-view'

type ResultIcon = ActivityIconKind

export function ActivityResultIcon({ kind }: { kind: ResultIcon }): React.JSX.Element {
  return <ActivityIcon kind={kind} className="activity-result-tree__icon" />
}

export function ActivityResultDisclosure({
  title,
  kind,
  root = false,
  children,
  actions,
  detailActions,
  detailSubtitle,
  viewer,
  defaultOpen,
  lazy = false,
  onExpandedChange
}: {
  title: string
  kind: ResultIcon
  root?: boolean
  children: ReactNode
  actions?: ReactNode
  detailActions?: ReactNode
  detailSubtitle?: string
  viewer?: ViewerDocument
  defaultOpen?: boolean
  lazy?: boolean
  onExpandedChange?: (expanded: boolean) => void
}): React.JSX.Element {
  const [activated, setActivated] = useState(defaultOpen ?? root)
  const [expanded, setExpanded] = useTimelineDisclosure(defaultOpen ?? false)
  if (root)
    return (
      <ResultPanel
        contextTitle={title}
        viewer={viewer}
        collapsible
        defaultOpen={defaultOpen ?? true}
        lazy={lazy}
        onExpandedChange={onExpandedChange}
      >
        {children}
      </ResultPanel>
    )
  return (
    <SearchHighlightContentContext.Provider value="result">
      <details
        className="activity-result-tree"
        open={expanded}
        onToggle={(event) => {
          if (event.target !== event.currentTarget) return
          setExpanded(event.currentTarget.open)
          if (event.currentTarget.open) setActivated(true)
          onExpandedChange?.(event.currentTarget.open)
        }}
      >
        <summary className="activity-result-tree__row">
          <ActivityResultIcon kind={kind} />
          <span className="activity-result-tree__title single-line-title" data-tooltip={title}>
            <span>
              <SearchHighlight text={title} />
            </span>
          </span>
          {actions}
        </summary>
        {(!lazy || activated || expanded) && (
          <div className="activity-result-tree__box-frame">
            <ResultDetailHeader
              title={title}
              kind={kind}
              viewer={viewer}
              actions={detailActions}
              subtitle={detailSubtitle}
            />
            <div className="activity-result-tree__box" data-select-all-scope>
              {children}
            </div>
          </div>
        )}
      </details>
    </SearchHighlightContentContext.Provider>
  )
}
