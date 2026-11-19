import type { KnowledgeSection, NavigationFile } from '../../../shared/navigation'

type View = 'metadata' | 'content'

export function FileSections({
  sections,
  file,
  view
}: {
  sections: KnowledgeSection[]
  file: NavigationFile
  view: View
}): React.JSX.Element {
  return (
    <div
      className="file-sections"
      aria-label={view === 'metadata' ? 'Section metadata' : 'Section content'}
    >
      {sections.map((section) => (
        <article key={section.section_id} className="file-sections__section">
          <header>
            <h3>Section {section.section_index}</h3>
            {section.source_range && (
              <span className="navigation-tool__muted">
                {file.navigation_type === 'page' ? 'Pages' : 'Source range'}:{' '}
                {section.source_range.join('–')}
              </span>
            )}
          </header>
          {view === 'content' ? (
            <div className="file-sections__text">
              {section.raw_content || 'This section has no stored text.'}
            </div>
          ) : (
            <dl>
              <dt>Summary</dt>
              <dd>{section.summary || 'No summary available.'}</dd>
              <dt>Keywords</dt>
              <dd>{section.keywords.join(', ') || 'None'}</dd>
              <dt>Conditions</dt>
              <dd>{section.conditions.join('\n') || 'None'}</dd>
              <dt>Definitions</dt>
              <dd>{section.definitions.join('\n') || 'None'}</dd>
              <dt>Section ID</dt>
              <dd>
                <code>{section.section_id}</code>
              </dd>
              <dt>Source element IDs</dt>
              <dd>
                <code>{section.source_element_ids.join(', ') || 'None'}</code>
              </dd>
            </dl>
          )}
        </article>
      ))}
    </div>
  )
}
