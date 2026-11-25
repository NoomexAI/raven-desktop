import type { ViewerDocument } from '../workspace/viewer'
import { ActivityIcon, type ActivityIconKind } from './ActivityIcon'
import { OpenInViewerButton } from './OpenInViewerButton'
import { SearchHighlight } from './SearchHighlight'
import type { ReactNode } from 'react'

const labels: Record<ActivityIconKind, string> = {
  list_knowledges: 'Knowledge',
  list_files: 'File',
  list_sections: 'Section',
  retrieval: 'Retrieved section',
  reconstruction: 'Source file',
  references: 'References',
  agent: 'Agent turn',
  prompt: 'Prompt',
  thinking: 'Thinking',
  tools: 'Tools',
  response: 'Response',
  memory: 'Memory',
  preference: 'Preference',
  result: 'Result'
}

export function ResultDetailHeader({
  title,
  kind,
  viewer,
  actions,
  subtitle
}: {
  title: string
  kind: ActivityIconKind
  viewer?: ViewerDocument
  actions?: ReactNode
  subtitle?: string
}): React.JSX.Element {
  return (
    <header className="result-detail__header">
      <span className="result-detail__icon">
        <ActivityIcon kind={kind} size={24} />
      </span>
      <div className="result-detail__identity">
        <h4 className="single-line-title" data-tooltip={title}>
          <SearchHighlight text={title} />
        </h4>
        <span
          className="result-detail__type single-line-title"
          data-tooltip={subtitle ?? labels[kind]}
        >
          <SearchHighlight text={subtitle ?? labels[kind]} />
        </span>
      </div>
      {(viewer || actions) && (
        <div className="result-detail__actions">
          {viewer && <OpenInViewerButton document={viewer} />}
          {actions}
        </div>
      )}
    </header>
  )
}
