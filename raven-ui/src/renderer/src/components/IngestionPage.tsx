import { useEffect, useState } from 'react'
import { taskIsActive, type Knowledge, type KnowledgeFileSelection } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { useQuickAccessTasks } from '../backend/useQuickAccessTasks'
import { IngestionProgress } from './IngestionProgress'

export function IngestionPage({
  initialKnowledge,
  connected
}: {
  initialKnowledge?: string
  connected: boolean
}): React.JSX.Element {
  const task = useQuickAccessTasks().ingestion
  const active = taskIsActive(task)
  const [knowledge, setKnowledge] = useState(initialKnowledge ?? '')
  const [knowledges, setKnowledges] = useState<Knowledge[]>([])
  const [file, setFile] = useState<KnowledgeFileSelection>()
  const [browsing, setBrowsing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!connected) return
    let current = true
    void window.api.listKnowledges().then(
      (items) => {
        if (current) setKnowledges(items)
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected])

  async function browse(): Promise<void> {
    setBrowsing(true)
    setError('')
    try {
      const selected = await window.api.pickKnowledgeFile()
      if (selected) setFile(selected)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBrowsing(false)
    }
  }

  async function ingest(): Promise<void> {
    if (!connected || active || !knowledge || !file || browsing) return
    setError('')
    try {
      await window.api.ingestKnowledgeFile(knowledge, file.id)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const selectedKnowledge = active ? (task?.knowledge ?? '') : knowledge
  return (
    <form
      className="ingestion-page"
      onSubmit={(event) => {
        event.preventDefault()
        void ingest()
      }}
    >
      <label className="ingestion-page__field">
        Knowledge
        <select
          value={selectedKnowledge}
          disabled={!connected || active || browsing}
          onFocus={() => {
            if (connected) void window.api.listKnowledges().then(setKnowledges, () => undefined)
          }}
          onChange={(event) => setKnowledge(event.currentTarget.value)}
        >
          <option value="">Select knowledge</option>
          {selectedKnowledge && !knowledges.some((item) => item.name === selectedKnowledge) && (
            <option value={selectedKnowledge}>{selectedKnowledge}</option>
          )}
          {knowledges.map(({ name }) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <div className="ingestion-page__file">
        <label className="ingestion-page__field">
          File name
          <input value={active ? (task?.filename ?? '') : (file?.name ?? '')} readOnly />
        </label>
        <button
          type="button"
          aria-label="Browse files"
          title="Browse files"
          disabled={!connected || active || browsing}
          onClick={() => void browse()}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 15.5v-11h5l2 2h8v2m-15 7h13l2.5-7H5z" />
          </svg>
        </button>
      </div>
      {(error || task?.error) && <p role="alert">{error || task?.error}</p>}
      <div className="ingestion-page__actions">
        {active ? (
          <button
            type="button"
            disabled={task?.cancelling}
            onClick={() =>
              void window.api.cancelQuickAccessTask('ingestion').catch((failure) => {
                setError(errorMessage(failure))
              })
            }
          >
            Cancel
          </button>
        ) : (
          <button type="submit" disabled={!connected || !knowledge || !file || browsing}>
            Ingest
          </button>
        )}
      </div>
      {task && <IngestionProgress task={task} />}
    </form>
  )
}
