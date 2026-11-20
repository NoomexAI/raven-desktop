import { useId, useState } from 'react'
import { errorMessage } from '../backend/errorMessage'
import { ResultSectionHeader } from './ResultSectionHeader'
import { ScrollableResultSection } from './ScrollableResultSection'
import {
  evidenceKey,
  type EvidenceReference,
  type RetrievalResult
} from '../../../shared/retrieval'

export function RetrievalResults({
  result,
  busy,
  connected,
  onReconstruct
}: {
  result: RetrievalResult
  busy: boolean
  connected: boolean
  onReconstruct: (references: EvidenceReference[]) => void
}): React.JSX.Element {
  const [selected, setSelected] = useState(() => new Set(result.sections.map(evidenceKey)))
  const [expanded, setExpanded] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportPath, setExportPath] = useState('')
  const bodyId = useId()
  const all = selected.size === result.sections.length
  async function exportEvidence(): Promise<void> {
    setExporting(true)
    setExportError('')
    setExportPath('')
    try {
      const path = await window.api.exportEvidence({
        sections: result.sections
          .filter((section) => selected.has(evidenceKey(section)))
          .map(({ knowledge_name, file_name, section_id }) => ({
            knowledge_name,
            file_name,
            section_id
          }))
      })
      if (path) setExportPath(path)
    } catch (error) {
      setExportError(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }
  return (
    <ScrollableResultSection>
      <ResultSectionHeader
        title="Retrieved sections"
        count={result.sections.length}
        controls={bodyId}
        expanded={expanded}
        onToggle={() => setExpanded((open) => !open)}
        toolbar={
          result.sections.length > 0 && (
            <div className="retrieval-results__selection">
              <label>
                <input
                  type="checkbox"
                  checked={all}
                  disabled={busy}
                  ref={(input) => {
                    if (input) input.indeterminate = selected.size > 0 && !all
                  }}
                  onChange={(event) =>
                    setSelected(
                      event.currentTarget.checked
                        ? new Set(result.sections.map(evidenceKey))
                        : new Set()
                    )
                  }
                />
                Select all
              </label>
              <span>{selected.size} selected</span>
            </div>
          )
        }
      >
        {result.agreement && <span className="retrieval-page__muted">{result.agreement}</span>}
      </ResultSectionHeader>
      <section
        id={bodyId}
        className="retrieval-results"
        aria-label="Retrieval results"
        hidden={!expanded}
      >
        {!result.sections.length ? (
          <p>No matching sections found. Try another query or scope.</p>
        ) : (
          <>
            <ul data-result-scroll>
              {result.sections.map((section) => (
                <li key={evidenceKey(section)} className="retrieval-result">
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.has(evidenceKey(section))}
                      disabled={busy}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked
                        setSelected((current) => {
                          const next = new Set(current)
                          if (checked) next.add(evidenceKey(section))
                          else next.delete(evidenceKey(section))
                          return next
                        })
                      }}
                    />
                    <span>
                      {section.knowledge_name} / {section.file_name}
                    </span>
                  </label>
                  <code>{section.section_id}</code>
                  {result.agreement && <small>{section.sources.join(' + ')}</small>}
                  <p className="retrieval-result__preview">
                    {section.raw_content.slice(0, 240)}
                    {section.raw_content.length > 240 ? '…' : ''}
                  </p>
                  <details>
                    <summary>Section content</summary>
                    <div className="retrieval-page__text">
                      {section.raw_content || 'No stored text.'}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <div className="retrieval-page__actions">
              <button
                type="button"
                disabled={exporting || !selected.size}
                onClick={() => void exportEvidence()}
              >
                {exporting ? 'Exporting…' : 'Export evidence'}
              </button>
              <button
                type="button"
                disabled={!connected || busy || !selected.size}
                onClick={() =>
                  onReconstruct(
                    result.sections
                      .filter((section) => selected.has(evidenceKey(section)))
                      .map(({ knowledge_name, file_name, section_id }) => ({
                        knowledge_name,
                        file_name,
                        section_id
                      }))
                  )
                }
              >
                Reconstruct selected ({selected.size})
              </button>
            </div>
            {exportError && <p role="alert">{exportError}</p>}
            {exportPath && (
              <p className="retrieval-page__muted" role="status">
                Evidence saved to {exportPath}
              </p>
            )}
          </>
        )}
      </section>
    </ScrollableResultSection>
  )
}
