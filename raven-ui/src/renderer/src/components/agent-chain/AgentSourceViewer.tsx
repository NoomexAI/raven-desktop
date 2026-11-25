import { useEffect, useRef, useState } from 'react'
import type { AgentSource } from '../../../../shared/agent-chain'
import type { RetrievalWorkspace } from '../../../../shared/retrieval'
import { errorMessage } from '../../backend/errorMessage'
import { ReconstructedFileContent } from '../ReconstructedSources'
import { RetrievalOperationStatus } from '../RetrievalOperationStatus'
import { taskIsActive } from '../../../../shared/backend'

export function AgentSourceViewer({
  source,
  conversationId,
  turnId,
  tabId,
  connected,
  workspace
}: {
  source: AgentSource
  conversationId: string
  turnId: string
  tabId: string
  connected: boolean
  workspace?: RetrievalWorkspace
}): React.JSX.Element {
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const operation = workspace?.reconstruction
  const attempt = useRef<Promise<void> | undefined>(operation ? Promise.resolve() : undefined)
  useEffect(() => {
    if (source.snapshot || !connected) return
    let current = true
    // Share the same request across StrictMode's effect replay and subsequent renders.
    attempt.current ??= Promise.resolve().then(() =>
      window.api.reconstructAgentSource(tabId, conversationId, turnId, source.key)
    )
    void attempt.current.catch((error) => {
      if (current) setError(errorMessage(error))
    })
    return () => {
      current = false
    }
  }, [source.snapshot, source.key, conversationId, turnId, tabId, connected, revision])
  const reconstructed =
    source.snapshot ??
    operation?.files?.find(
      (file) => file.knowledge_name === source.knowledge_name && file.file_name === source.file_name
    )
  const file = reconstructed
    ? {
        ...reconstructed,
        sections: reconstructed.sections.map((section) => ({
          ...section,
          highlighted: source.read_whole_file || source.highlighted_ids.includes(section.section_id)
        }))
      }
    : undefined
  return (
    <div className="agent-source-viewer">
      {!file && !operation && !error && connected && <p role="status">Preparing reconstruction…</p>}
      {!file && !connected && <p role="status">Connect to RAVEN to reconstruct this source.</p>}
      {operation && (
        <RetrievalOperationStatus
          operation={operation}
          onCancel={() => {
            void window.api.cancelRetrieval(tabId).catch((error) => setError(errorMessage(error)))
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      {(error || operation?.status === 'failed' || operation?.status === 'cancelled') && (
        <button
          type="button"
          disabled={!connected}
          onClick={() => {
            attempt.current = undefined
            setError('')
            setRevision((value) => value + 1)
          }}
        >
          Retry
        </button>
      )}
      {operation?.status === 'cancelled' && (
        <p className="activity-muted">Reconstruction cancelled.</p>
      )}
      {file && (!operation || !taskIsActive(operation)) && (
        <ReconstructedFileContent
          file={file}
          selectionLabel="sections retrieved or read"
          highlightLabel="Retrieved / read"
        />
      )}
    </div>
  )
}
