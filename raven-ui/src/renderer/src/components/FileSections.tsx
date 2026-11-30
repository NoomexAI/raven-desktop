import type { KnowledgeSection, NavigationFile } from '../../../shared/navigation'
import type { NavigationSearch } from '../workspace/navigation-search'
import { NavigationMatch } from './NavigationSearchBar'

type View = 'metadata' | 'content'

export function FileSections({
  sections,
  file,
  view,
  search = { query: '', field: 'all' }
}: {
  sections: KnowledgeSection[]
  file: NavigationFile
  view: View
  search?: NavigationSearch
}): React.JSX.Element {
  return (
    <div
      className="file-sections"
      aria-label={view === 'metadata' ? 'Section metadata' : 'Section content'}
    >
      {sections.map((section) => (
        <article key={section.section_id} className="file-sections__section">
          <header>
            <h3 className="single-line-title" data-tooltip={`Section ${section.section_index}`}>
              <NavigationMatch
                text={`Section ${section.section_index}`}
                field="sectionIndex"
                search={search}
              />
            </h3>
            {section.source_range && (
              <span className="navigation-tool__muted">
                {file.navigation_type === 'page' ? 'Pages' : 'Source range'}:{' '}
                <NavigationMatch
                  text={section.source_range.join('–')}
                  field="sourceRange"
                  search={search}
                />
              </span>
            )}
          </header>
          {view === 'content' ? (
            <div className="file-sections__text" data-select-all-scope>
              <NavigationMatch
                text={section.raw_content || 'This section has no stored text.'}
                field="content"
                search={search}
              />
            </div>
          ) : (
            <dl data-select-all-scope>
              <dt>Summary</dt>
              <dd>
                <NavigationMatch
                  text={section.summary || 'No summary available.'}
                  field="summary"
                  search={search}
                />
              </dd>
              <dt>Keywords</dt>
              <dd>
                <NavigationMatch
                  text={section.keywords.join(', ') || 'None'}
                  field="keywords"
                  search={search}
                />
              </dd>
              <dt>Conditions</dt>
              <dd>
                <NavigationMatch
                  text={section.conditions.join('\n') || 'None'}
                  field="conditions"
                  search={search}
                />
              </dd>
              <dt>Definitions</dt>
              <dd>
                <NavigationMatch
                  text={section.definitions.join('\n') || 'None'}
                  field="definitions"
                  search={search}
                />
              </dd>
              <dt>Section ID</dt>
              <dd>
                <code>
                  <NavigationMatch text={section.section_id} field="sectionId" search={search} />
                </code>
              </dd>
              <dt>Source element IDs</dt>
              <dd>
                <code>
                  <NavigationMatch
                    text={section.source_element_ids.join(', ') || 'None'}
                    field="sourceElementIds"
                    search={search}
                  />
                </code>
              </dd>
            </dl>
          )}
        </article>
      ))}
    </div>
  )
}
