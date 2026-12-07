import { useEffect, useState } from 'react'
import type { IngestionQueueItem, Knowledge, KnowledgeFileSelection } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { useIngestionQueue } from '../backend/useIngestionQueue'
import { IngestionProgress } from './IngestionProgress'
import { KnowledgeSelect } from './KnowledgeSelect'

const itemStatus: Record<IngestionQueueItem['status'], string> = {
  pending: 'Pending',
  running: 'Ingesting',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled'
}

const itemOrder: Record<IngestionQueueItem['status'], number> = {
  running: 0,
  pending: 1,
  failed: 2,
  cancelled: 2,
  completed: 3
}

export function IngestionPage({
  initialKnowledge,
  connected
}: {
  initialKnowledge?: string
  connected: boolean
}): React.JSX.Element {
  const queue = useIngestionQueue()
  const [knowledge, setKnowledge] = useState(initialKnowledge ?? '')
  const [knowledges, setKnowledges] = useState<Knowledge[]>([])
  const [files, setFiles] = useState<KnowledgeFileSelection[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [knowledgeError, setKnowledgeError] = useState('')

  useEffect(() => {
    if (!connected) return
    let generation = 0
    function refresh(): void {
      const version = ++generation
      void window.api.listKnowledges().then(
        (items) => {
          if (version !== generation) return
          setKnowledges(items)
          setKnowledgeError('')
        },
        (failure) => {
          if (version === generation) setKnowledgeError(errorMessage(failure))
        }
      )
    }
    const unsubscribe = window.api.onKnowledgesChanged(refresh)
    refresh()
    return () => {
      generation++
      unsubscribe()
    }
  }, [connected, initialKnowledge])

  async function perform(action: () => Promise<void>): Promise<void> {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function addFiles(start: boolean): Promise<void> {
    await window.api.enqueueIngestion(
      knowledge,
      files.map(({ id }) => id),
      start
    )
    setFiles([])
  }

  const items = (
    initialKnowledge ? queue.items.filter((item) => item.knowledge === knowledge) : queue.items
  ).toSorted((left, right) => {
    const leftOrder = left.id === queue.activeId ? -1 : itemOrder[left.status]
    const rightOrder = right.id === queue.activeId ? -1 : itemOrder[right.status]
    return leftOrder - rightOrder
  })
  const active = queue.items.find((item) => item.id === queue.activeId)
  const pending = queue.items.some(({ status }) => status === 'pending')
  const cancelling = queue.mode === 'cancelling'
  const queueRunning = queue.mode === 'running' || cancelling || active?.status === 'running'
  const canAdd =
    connected &&
    !busy &&
    !cancelling &&
    knowledges.some(({ name }) => name === knowledge) &&
    files.length > 0
  const canClear = items.some(
    (item) => item.id !== queue.activeId && item.status !== 'pending' && item.status !== 'running'
  )
  const pausing = queue.mode === 'paused' && active?.status === 'running'
  const cancellationFailed = Boolean(active?.task?.error && !active.task.cancelling)
  const pauseFailed = pausing && cancellationFailed
  const canCancel = cancelling ? cancellationFailed : pending || active?.status === 'running'
  const paths = files.map(({ path }) => path).join('\n')

  return (
    <div className="ingestion-page">
      <form
        className="ingestion-page__form"
        onSubmit={(event) => {
          event.preventDefault()
          if (canAdd) void perform(() => addFiles(queue.mode === 'idle'))
        }}
      >
        <fieldset
          className="ingestion-page__knowledge"
          disabled={!connected || busy || queueRunning}
        >
          <KnowledgeSelect value={knowledge} options={knowledges} onChange={setKnowledge} />
        </fieldset>
        <div className="ingestion-page__file">
          <label className="ingestion-page__field">
            File paths
            <textarea
              value={paths}
              data-tooltip={paths || undefined}
              rows={Math.min(3, Math.max(1, files.length))}
              readOnly
            />
          </label>
          <button
            type="button"
            aria-label="Browse files"
            data-tooltip="Browse files"
            disabled={!connected || busy}
            onClick={() =>
              void perform(async () => {
                const selected = await window.api.pickKnowledgeFiles()
                if (selected.length) setFiles(selected)
              })
            }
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
        <div className="ingestion-page__actions">
          <button
            type="button"
            disabled={!canAdd}
            onClick={() => void perform(() => addFiles(false))}
          >
            Add to queue
          </button>
          {queue.mode === 'idle' && (
            <button
              type="submit"
              disabled={!canAdd}
              aria-label="Ingest selected files and start queue"
            >
              Ingest
            </button>
          )}
        </div>
      </form>

      <section className="ingestion-page__queue" aria-label="Ingestion queue">
        <div className="ingestion-page__queue-header">
          <p role="status">
            {cancelling
              ? cancellationFailed
                ? 'Queue cancellation failed'
                : 'Cancelling queue…'
              : pausing && !pauseFailed
                ? 'Pausing queue…'
                : queue.mode === 'paused'
                  ? 'Queue paused'
                  : queue.mode === 'running'
                    ? 'Queue running'
                    : 'Queue'}
          </p>
          <div className="ingestion-page__actions">
            <button
              type="button"
              disabled={busy || !canClear}
              onClick={() =>
                void perform(() =>
                  window.api.clearIngestionHistory(initialKnowledge ? knowledge : undefined)
                )
              }
            >
              Clear history
            </button>
            <button
              type="button"
              disabled={busy || !canCancel}
              onClick={() => void perform(window.api.cancelIngestionQueue)}
            >
              {cancelling && cancellationFailed ? 'Retry cancel queue' : 'Cancel queue'}
            </button>
            {(queue.mode === 'running' || pauseFailed) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void perform(window.api.pauseIngestionQueue)}
              >
                {pauseFailed ? 'Retry pause' : 'Pause queue'}
              </button>
            )}
            {(queue.mode === 'idle' || queue.mode === 'paused') && !pauseFailed && (
              <button
                type="button"
                disabled={!connected || busy || !pending || pausing}
                onClick={() => void perform(window.api.startIngestionQueue)}
              >
                {queue.mode === 'paused' ? 'Resume queue' : 'Start queue'}
              </button>
            )}
          </div>
        </div>
        {knowledgeError && <p role="alert">{knowledgeError}</p>}
        {error && <p role="alert">{error}</p>}
        {(pauseFailed || (cancelling && cancellationFailed)) &&
          active?.knowledge !== knowledge &&
          initialKnowledge && <p role="alert">{active?.task?.error}</p>}
        {items.length === 0 ? (
          <p>No files in this queue.</p>
        ) : (
          <ol className="ingestion-page__items">
            {items.map((item) => (
              <li key={item.id} className="ingestion-page__item">
                <div>
                  <strong>{item.sourcePath.split(/[\\/]/).at(-1)}</strong>{' '}
                  <span>
                    {item.status === 'running' && cancelling
                      ? 'Cancelling…'
                      : itemStatus[item.status]}
                  </span>
                </div>
                <small>
                  {item.knowledge} · {item.sourcePath}
                </small>
                {item.task?.error && <p role="alert">{item.task.error}</p>}
                {item.task && <IngestionProgress task={item.task} />}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
