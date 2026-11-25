import { useState } from 'react'
import { errorMessage } from '../backend/errorMessage'
import { ActivityResultDisclosure } from './ActivityResultDisclosure'
import { RetrievedSectionContent } from './ResultContent'
import { ResultTree } from './ResultTree'
import {
  evidenceKey,
  type EvidenceReference,
  type RetrievalResult
} from '../../../shared/retrieval'

export function RetrievalResults({
  result,
  busy,
  connected,
  onReconstruct,
  sourceKey
}: {
  result: RetrievalResult
  sourceKey?: string
  busy: boolean
  connected: boolean
  onReconstruct: (references: EvidenceReference[]) => void
}): React.JSX.Element {
  const [selected, setSelected] = useState(() => new Set(result.sections.map(evidenceKey)))
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportPath, setExportPath] = useState('')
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
  const actions = (
    <>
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
  )
  return (
    <div className="activity-retrieval-results">
      {!!result.sections.length && (
        <div className="activity-result-tree__selection">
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
                  event.target.checked ? new Set(result.sections.map(evidenceKey)) : new Set()
                )
              }
            />{' '}
            Select all
          </label>
          <span>
            {selected.size} selected{result.agreement ? ` · ${result.agreement}` : ''}
          </span>
        </div>
      )}
      <ResultTree>
        {result.sections.map((section) => (
          <ActivityResultDisclosure
            viewer={{
              kind: 'retrieved-section',
              key: JSON.stringify([sourceKey, 'retrieved-section', evidenceKey(section)]),
              title: `${section.file_name} · ${section.section_id}`,
              section,
              agreement: result.agreement
            }}
            key={evidenceKey(section)}
            kind="list_sections"
            title={`${section.file_name} · ${section.section_id}`}
            actions={
              <input
                aria-label={`Select section ${section.section_id}`}
                type="checkbox"
                disabled={busy}
                checked={selected.has(evidenceKey(section))}
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  const checked = event.target.checked
                  setSelected((current) => {
                    const next = new Set(current)
                    if (checked) next.add(evidenceKey(section))
                    else next.delete(evidenceKey(section))
                    return next
                  })
                }}
              />
            }
          >
            <RetrievedSectionContent section={section} agreement={result.agreement} />
          </ActivityResultDisclosure>
        ))}
      </ResultTree>
      {!result.sections.length && <p className="activity-muted">No matching sections found.</p>}
      {!!result.sections.length && actions}
    </div>
  )
}
