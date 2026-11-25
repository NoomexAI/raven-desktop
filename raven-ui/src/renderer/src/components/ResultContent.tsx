import type { RetrievedSection } from '../../../shared/retrieval'

import { valueText } from '../workspace/result-format'
import { SearchHighlight } from './SearchHighlight'
import { formatResourceDate } from './resourceDate'
import { UiIcon, type UiIconName } from './UiIcon'

function FieldIcon({ name }: { name: string }): React.JSX.Element {
  const icon: UiIconName = /(?:_at|date|time)$/.test(name)
    ? 'calendar'
    : /summary|content|text|response/.test(name)
      ? 'summary'
      : /id$|index|count|number|sequence/.test(name)
        ? 'number'
        : 'layers'
  return <UiIcon name={icon} />
}

function MetadataValue({ name, value }: { name: string; value: unknown }): React.JSX.Element {
  if (
    typeof value === 'string' &&
    /(?:_at|date|time)$/.test(name) &&
    !Number.isNaN(Date.parse(value))
  )
    return (
      <time className="result-metadata__value-tag" dateTime={value}>
        <SearchHighlight text={formatResourceDate(value)} />
      </time>
    )
  const text = <SearchHighlight text={valueText(value)} />
  return typeof value === 'number' || /(?:^|_)id$|^status$/.test(name) ? (
    <span className="result-metadata__value-tag">{text}</span>
  ) : (
    <>{text}</>
  )
}

export function MetadataContent({
  item,
  title
}: {
  item: Record<string, unknown>
  title?: string
}): React.JSX.Element {
  return (
    <>
      <dl className="activity-details result-metadata">
        {Object.entries(item)
          .filter(
            ([key, value]) =>
              key !== 'raw_content' &&
              !(
                title !== undefined &&
                ['name', 'safe_name', 'file_name'].includes(key) &&
                value === title
              )
          )
          .map(([key, value]) => (
            <div key={key}>
              <dt>
                <FieldIcon name={key} />
                <SearchHighlight
                  text={key
                    .replaceAll('_', ' ')
                    .replace(/\b\w/g, (letter) => letter.toUpperCase())
                    .replace(/\bIds\b/g, 'IDs')
                    .replace(/\bId\b/g, 'ID')}
                />
              </dt>
              <dd>
                <MetadataValue name={key} value={value} />
              </dd>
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
