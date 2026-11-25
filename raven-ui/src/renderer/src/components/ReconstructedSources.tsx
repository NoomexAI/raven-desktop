import type { ReconstructedFile } from '../../../shared/retrieval'
import { useRef, useState } from 'react'
import { ActivityResultDisclosure } from './ActivityResultDisclosure'
import { OpenInViewerButton } from './OpenInViewerButton'
import type { ViewerDocument } from '../workspace/viewer'

function ActivityReconstructedFile({
  file,
  sourceKey
}: {
  file: ReconstructedFile
  sourceKey?: string
}): React.JSX.Element {
  const document: ViewerDocument = {
    kind: 'reconstructed-file',
    key: JSON.stringify([sourceKey, 'reconstructed-file', file.knowledge_name, file.file_name]),
    title: file.file_name,
    file
  }
  return (
    <ActivityResultDisclosure kind="list_files" title={file.file_name}>
      <ReconstructedFileContent file={file} viewer={document} />
    </ActivityResultDisclosure>
  )
}

export function ReconstructedFileContent({
  file,
  viewer,
  selectionLabel = 'retrieved sections',
  highlightLabel = 'Retrieved'
}: {
  file: ReconstructedFile
  viewer?: ViewerDocument
  selectionLabel?: string
  highlightLabel?: string
}): React.JSX.Element {
  const header = useRef<HTMLDivElement>(null)
  const sections = useRef(new Map<string, HTMLElement>())
  const [current, setCurrent] = useState<string>()
  const highlighted = file.sections.filter((section) => section.highlighted)
  const navigationLabel = highlightLabel === 'Retrieved' ? 'retrieved' : 'highlighted'
  const currentIndex = highlighted.findIndex((section) => section.section_id === current)
  function navigate(direction: number): void {
    if (!highlighted.length) return
    const index =
      currentIndex < 0
        ? direction > 0
          ? 0
          : highlighted.length - 1
        : (currentIndex + direction + highlighted.length) % highlighted.length
    const id = highlighted[index].section_id
    const section = sections.current.get(id)
    const box = section?.closest<HTMLElement>('.activity-result-tree__box, .workspace-tabs__panel')
    if (!section || !box) return
    setCurrent(id)
    box.scrollTo({
      top:
        box.scrollTop +
        section.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        (header.current?.offsetHeight ?? 0) -
        8,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    })
  }
  return (
    <>
      <div className="activity-result-tree__file-header" ref={header}>
        <div className="activity-result-tree__file-heading">
          <span>
            {file.knowledge_name} / {file.file_name}
          </span>
          <small aria-live="polite">
            {highlighted.length} {selectionLabel}
          </small>
        </div>
        <div
          className="activity-result-tree__arrows"
          role="group"
          aria-label={`Navigate ${navigationLabel} sections in ${file.file_name}`}
        >
          {viewer && <OpenInViewerButton document={viewer} />}
          {[-1, 1].map((direction) => (
            <button
              key={direction}
              type="button"
              disabled={!highlighted.length}
              aria-label={`${direction < 0 ? 'Previous' : 'Next'} ${navigationLabel} section`}
              data-tooltip={`${direction < 0 ? 'Previous' : 'Next'} ${navigationLabel} section`}
              onClick={() => navigate(direction)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d={direction < 0 ? 'm4 11 6-6 6 6M10 5v12' : 'm4 9 6 6 6-6M10 3v12'} />
              </svg>
            </button>
          ))}
          <span
            className="activity-result-tree__position"
            aria-live="polite"
            aria-label={`Current ${navigationLabel} section`}
          >
            {currentIndex + 1} / {highlighted.length}
          </span>
        </div>
      </div>
      {file.sections.map((section, index) => (
        <article
          key={section.section_id}
          className="activity-result-tree__source-section"
          data-highlighted={section.highlighted}
          data-current={current === section.section_id}
          ref={(element) => {
            if (element) sections.current.set(section.section_id, element)
            else sections.current.delete(section.section_id)
          }}
        >
          <header>
            <strong>Section {index + 1}</strong>
            {section.highlighted && <span>{highlightLabel}</span>}
            {section.source_range && (
              <small>
                {file.navigation_type === 'page' ? 'Pages' : 'Source range'}:{' '}
                {section.source_range.join('–')}
              </small>
            )}
          </header>
          <div className="activity-output__text">{section.raw_content || 'No stored text.'}</div>
        </article>
      ))}
    </>
  )
}

export function ReconstructedSources({
  files,
  sourceKey
}: {
  files: ReconstructedFile[]
  sourceKey?: string
}): React.JSX.Element {
  return (
    <div>
      {files.map((file) => (
        <ActivityReconstructedFile
          key={JSON.stringify([file.knowledge_name, file.file_name])}
          file={file}
          sourceKey={sourceKey}
        />
      ))}
      {!files.length && <p className="activity-muted">No reconstructed files.</p>}
    </div>
  )
}
