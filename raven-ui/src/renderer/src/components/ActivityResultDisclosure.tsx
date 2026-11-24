import type { ReactNode } from 'react'
import type { ActivityKind } from '../../../shared/activities'
import './activity-result-tree.css'
import type { ViewerDocument } from '../workspace/viewer'
import { OpenInViewerButton } from './OpenInViewerButton'

type ResultIcon = ActivityKind | 'references'

export function ActivityResultIcon({ kind }: { kind: ResultIcon }): React.JSX.Element {
  const paths: Record<ResultIcon, string> = {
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
  kind,
  root = false,
  children,
  actions,
  viewer
}: {
  title: string
  kind: ResultIcon
  root?: boolean
  children: ReactNode
  actions?: ReactNode
  viewer?: ViewerDocument
}): React.JSX.Element {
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
    <details
      className={`activity-result-tree${root ? ' activity-result-tree--root' : ''}`}
      open={root || undefined}
    >
      <summary className="activity-result-tree__row">
        <ActivityResultIcon kind={kind} />
        <span className="activity-result-tree__title">{title}</span>
        {actions}
      </summary>
      {root ? (
        <div className="activity-result-tree__children">{content}</div>
      ) : (
        <div className="activity-result-tree__box-frame">
          <div className="activity-result-tree__box">{content}</div>
        </div>
      )}
    </details>
  )
}
