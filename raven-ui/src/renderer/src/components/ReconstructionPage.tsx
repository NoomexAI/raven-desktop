import { useState } from 'react'
import { taskIsActive } from '../../../shared/backend'
import type { ImportedEvidence } from '../../../shared/evidence'
import type { RetrievalWorkspace } from '../../../shared/retrieval'
import { errorMessage } from '../backend/errorMessage'
import { RetrievalOperationStatus } from './RetrievalOperationStatus'
import { ReconstructedSources } from './ReconstructedSources'
import { ActivityResultDisclosure } from './ActivityResultDisclosure'
import './retrieval-page.css'
import { useToolState } from '../workspace/tool-state-context'
import { useRestoredToolResults } from '../backend/useRestoredToolResults'
import { ToolRestoreNotice } from './ToolRestoreNotice'
import { reconstructionResultSummary } from '../workspace/retrieval-result-summary'

export function ReconstructionPage({
  tabId,
  connected,
  workspace
}: {
  tabId: string
  connected: boolean
  workspace?: RetrievalWorkspace
}): React.JSX.Element {
  const { state, update } = useToolState()
  const restored = useRestoredToolResults(connected, workspace)
  const [evidence, setEvidence] = useState<ImportedEvidence | undefined>(state.evidence)
  const [opening, setOpening] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const operation = restored.workspace.reconstruction
  const summary = reconstructionResultSummary(operation?.files ?? [])
  const busy = submitting || taskIsActive(operation)
  async function open(): Promise<void> {
    setOpening(true)
    setError('')
    try {
      const selected = await window.api.openEvidence()
      if (selected) {
        setEvidence(selected)
        update({ evidence: selected })
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setOpening(false)
    }
  }
  async function run(): Promise<void> {
    if (!evidence || busy || !connected) return
    setError('')
    setSubmitting(true)
    try {
      await window.api.reconstructEvidence(tabId, evidence.document.sections)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSubmitting(false)
    }
  }
  const files = evidence
    ? new Set(
        evidence.document.sections.map((section) =>
          JSON.stringify([section.knowledge_name, section.file_name])
        )
      ).size
    : 0
  return (
    <div className="retrieval-page reconstruction-page">
      <header>
        <h2>Reconstruct</h2>
        <p className="retrieval-page__muted">
          Reconstruct source files from exported evidence. Referenced knowledges and files must be
          available in RAVEN.
        </p>
      </header>
      <div className="reconstruction-page__file">
        <label>
          Evidence JSON
          <input readOnly value={evidence?.path ?? ''} placeholder="Choose an evidence JSON file" />
        </label>
        <button type="button" disabled={opening || busy} onClick={() => void open()}>
          {opening ? 'Opening…' : 'Browse'}
        </button>
      </div>
      {evidence && (
        <details className="reconstruction-page__references">
          <summary>
            {evidence.document.sections.length} sections · {files} files
          </summary>
          <ul>
            {evidence.document.sections.map((section) => (
              <li key={JSON.stringify(section)}>
                <span>
                  {section.knowledge_name} / {section.file_name}
                </span>
                <code>{section.section_id}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="retrieval-page__actions">
        <button
          type="button"
          disabled={!evidence || !connected || busy || opening}
          onClick={() => void run()}
        >
          Reconstruct
        </button>
      </div>
      <ToolRestoreNotice loading={restored.loading} warnings={restored.warnings} />
      {!connected && <p role="status">Connect to RAVEN to reconstruct sources.</p>}
      {error && <p role="alert">{error}</p>}
      {operation && !operation.id?.startsWith('restored:') && (
        <RetrievalOperationStatus
          operation={operation}
          onCancel={() => {
            void window.api
              .cancelRetrieval(tabId)
              .catch((failure) => setError(errorMessage(failure)))
          }}
        />
      )}
      <div className="retrieval-page__outputs">
        {operation?.status === 'completed' && operation.files && (
          <ActivityResultDisclosure
            kind="reconstruction"
            title={summary.title}
            description={summary.description}
            root
          >
            <ReconstructedSources
              key={operation.id}
              sourceKey={operation.id ?? tabId}
              files={operation.files}
            />
          </ActivityResultDisclosure>
        )}
      </div>
    </div>
  )
}
