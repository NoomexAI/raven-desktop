import type { ReconstructedFile } from '../../../shared/retrieval'
import { useId, useRef, useState } from 'react'
import { ResultSectionHeader } from './ResultSectionHeader'
import { ScrollableResultSection } from './ScrollableResultSection'
import { pinResultHeader } from '../workspace/result-section-scroll'

function sectionKey(file: ReconstructedFile, id: string): string {
  return JSON.stringify([file.knowledge_name, file.file_name, id])
}

export function ReconstructedSources({ files }: { files: ReconstructedFile[] }): React.JSX.Element {
  const list = useRef<HTMLDivElement>(null)
  const sections = useRef(new Map<string, HTMLElement>())
  const [current, setCurrent] = useState<string>()
  const [expanded, setExpanded] = useState(true)
  const bodyId = useId()
  const highlighted = files.flatMap((file) =>
    file.sections
      .filter((section) => section.highlighted)
      .map((section) => sectionKey(file, section.section_id))
  )
  const currentIndex = current ? highlighted.indexOf(current) : -1

  function navigate(direction: number): void {
    if (!highlighted.length || !list.current) return
    const index =
      currentIndex < 0
        ? direction > 0
          ? 0
          : highlighted.length - 1
        : (currentIndex + direction + highlighted.length) % highlighted.length
    const key = highlighted[index]
    const section = sections.current.get(key)
    if (!section) return
    setExpanded(true)
    requestAnimationFrame(() => {
      if (!list.current || !section.isConnected) return
      const file = section.closest('details')
      if (file) file.open = true
      const wrapper = list.current.closest('.retrieval-disclosure')
      const parent = wrapper?.closest<HTMLElement>('.workspace-tabs__panel')
      const header = wrapper?.querySelector<HTMLElement>('.retrieval-disclosure__header')
      if (parent && header) pinResultHeader(parent, header)
      const top =
        list.current.scrollTop +
        section.getBoundingClientRect().top -
        list.current.getBoundingClientRect().top -
        list.current.clientTop -
        8
      list.current.scrollTo({
        top,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth'
      })
    })
    setCurrent(key)
  }
  return (
    <ScrollableResultSection>
      <ResultSectionHeader
        title="Reconstructed sources"
        description="Selected sections are highlighted within their stored source files."
        controls={bodyId}
        expanded={expanded}
        onToggle={() => setExpanded((open) => !open)}
      >
        <div
          className="reconstructed-sources__navigation"
          role="group"
          aria-label="Navigate retrieved sections"
        >
          <span className="retrieval-page__muted" aria-live="polite">
            {currentIndex >= 0
              ? `${currentIndex + 1} / ${highlighted.length}`
              : `${highlighted.length}`}
          </span>
          <button
            type="button"
            disabled={!highlighted.length}
            aria-label="Previous retrieved section"
            data-tooltip="Previous retrieved section"
            onClick={() => navigate(-1)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m4 11 6-6 6 6M10 5v12" />
            </svg>
          </button>
          <button
            type="button"
            disabled={!highlighted.length}
            aria-label="Next retrieved section"
            data-tooltip="Next retrieved section"
            onClick={() => navigate(1)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m4 9 6 6 6-6M10 3v12" />
            </svg>
          </button>
        </div>
      </ResultSectionHeader>
      <section
        id={bodyId}
        className="reconstructed-sources"
        aria-label="Reconstructed sources"
        hidden={!expanded}
      >
        <div
          className="reconstructed-sources__list"
          data-result-scroll
          ref={list}
          tabIndex={0}
          role="region"
          aria-label="Reconstructed source files"
        >
          {files.map((file) => (
            <details key={JSON.stringify([file.knowledge_name, file.file_name])} open>
              <summary>
                {file.knowledge_name} / {file.file_name}
              </summary>
              {file.sections.map((section, index) => (
                <article
                  key={section.section_id}
                  data-highlighted={section.highlighted}
                  data-current={current === sectionKey(file, section.section_id)}
                  ref={(element) => {
                    const key = sectionKey(file, section.section_id)
                    if (element) sections.current.set(key, element)
                    else sections.current.delete(key)
                  }}
                  className="reconstructed-sources__section"
                >
                  <header>
                    <strong>Section {index + 1}</strong>
                    {section.highlighted && <span>Retrieved</span>}
                    {section.source_range && (
                      <small>
                        {file.navigation_type === 'page' ? 'Pages' : 'Source range'}:{' '}
                        {section.source_range.join('–')}
                      </small>
                    )}
                  </header>
                  <div className="retrieval-page__text">
                    {section.raw_content || 'No stored text.'}
                  </div>
                </article>
              ))}
            </details>
          ))}
        </div>
      </section>
    </ScrollableResultSection>
  )
}
