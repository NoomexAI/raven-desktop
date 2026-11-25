import { useEffect, useRef, useState } from 'react'
import type { KnowledgeSection } from '../../../shared/navigation'
import type { FileHits, FindOptions, TextHit } from '../workspace/document-find'
import { ActivityResultDisclosure } from './ActivityResultDisclosure'
import { ResultPanel } from './ResultPanel'
import { ResultTree } from './ResultTree'

function SectionCard({
  source,
  hit,
  options
}: {
  source: FileHits
  hit: TextHit
  options: FindOptions
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const [section, setSection] = useState<KnowledgeSection>()
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const content = useRef<HTMLDivElement>(null)
  function moveMatch(direction: number): void {
    const next = (active + direction + hit.offsets.length) % hit.offsets.length
    setActive(next)
    content.current
      ?.querySelector(`[data-match="${next}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  useEffect(() => {
    if (!expanded || section) return
    let current = true
    window.api.readSection(source.knowledge, source.file, hit.sectionId).then(
      (value) => {
        if (current) {
          setSection(value)
          setError('')
        }
      },
      (reason) => {
        if (current) setError(String(reason))
      }
    )
    return () => {
      current = false
    }
  }, [expanded, section, source.knowledge, source.file, hit.sectionId])
  const parts: React.ReactNode[] = []
  let end = 0
  if (section) {
    for (const [index, offset] of hit.offsets.entries()) {
      parts.push(
        section.raw_content.slice(end, offset),
        <mark key={offset} data-match={index} data-active={index === active}>
          {section.raw_content.slice(offset, offset + options.query.length)}
        </mark>
      )
      end = offset + options.query.length
    }
    parts.push(section.raw_content.slice(end))
  }
  return (
    <div className="find-result">
      <ActivityResultDisclosure
        kind="list_sections"
        title={`${source.knowledge} / ${source.file} / Section ${hit.sectionIndex}`}
        onExpandedChange={setExpanded}
        lazy
        actions={
          <span className="activity-result-tree__arrows">
            {expanded && (
              <>
                <button
                  type="button"
                  disabled={!section}
                  aria-label="Previous match"
                  data-tooltip="Previous match"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    moveMatch(-1)
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    aria-hidden="true"
                  >
                    <path d="M8 13V3m-4 4 4-4 4 4" />
                  </svg>
                </button>
                <button
                  type="button"
                  disabled={!section}
                  aria-label="Next match"
                  data-tooltip="Next match"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    moveMatch(1)
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    aria-hidden="true"
                  >
                    <path d="M8 3v10m-4-4 4 4 4-4" />
                  </svg>
                </button>
              </>
            )}
            <span className="activity-result-tree__position">
              {expanded
                ? `${active + 1} / ${hit.offsets.length}`
                : `${hit.offsets.length} ${hit.offsets.length === 1 ? 'match' : 'matches'}`}
            </span>
          </span>
        }
      >
        {expanded && (
          <div ref={content} className="find-result__content">
            {error ? (
              <p role="alert">{error}</p>
            ) : section ? (
              parts
            ) : (
              <p className="retrieval-page__muted">Loading section…</p>
            )}
          </div>
        )}
      </ActivityResultDisclosure>
    </div>
  )
}

export function FindResults({
  results,
  options
}: {
  results: FileHits[]
  options: FindOptions
}): React.JSX.Element {
  return (
    <section className="find-results" aria-label="Search results">
      <ResultPanel>
        <ResultTree>
          {results.flatMap((source) =>
            source.hits.map((hit) => (
              <SectionCard
                key={JSON.stringify([source.knowledge, source.file, hit.sectionId])}
                source={source}
                hit={hit}
                options={options}
              />
            ))
          )}
        </ResultTree>
      </ResultPanel>
    </section>
  )
}
