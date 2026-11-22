import type { RetrievedSection } from '../../../shared/retrieval'

import { valueText } from '../workspace/result-format'

export function MetadataContent({ item }: { item: Record<string, unknown> }): React.JSX.Element {
  return (
    <>
      <dl className="activity-details">
        {Object.entries(item)
          .filter(([key]) => key !== 'raw_content')
          .map(([key, value]) => (
            <div key={key}>
              <dt>{key.replaceAll('_', ' ')}</dt>
              <dd>{valueText(value)}</dd>
            </div>
          ))}
      </dl>
      {typeof item.raw_content === 'string' && (
        <section className="activity-output__content" aria-label="Section content">
          <h4>Content</h4>
          <div className="activity-output__text">{item.raw_content || 'No stored content.'}</div>
        </section>
      )}
    </>
  )
}

export function RetrievedSectionContent({
  section,
  agreement
}: {
  section: RetrievedSection
  agreement?: string
}): React.JSX.Element {
  return (
    <>
      <p className="activity-muted">
        {section.knowledge_name} / {section.file_name}
      </p>
      {agreement && <p className="activity-muted">{section.sources.join(' + ')}</p>}
      <div className="activity-output__text">{section.raw_content || 'No stored text.'}</div>
    </>
  )
}
