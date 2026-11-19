import { useState, type FormEvent } from 'react'
import { taskIsActive } from '../../../shared/backend'
import {
  retrievalMethods,
  type EvidenceReference,
  type RetrievalInput,
  type RetrievalMethod,
  type RetrievalOperation,
  type RetrievalWorkspace
} from '../../../shared/retrieval'
import { retrievalOptionNames, validateRetrievalInput } from '../../../shared/retrieval-input'
import { errorMessage } from '../backend/errorMessage'
import { DocumentScope } from './ConversationScope'
import { ModelSelect } from './ModelSelect'
import { RetrievalOptions } from './RetrievalOptions'
import { RetrievalProgress } from './RetrievalProgress'
import { RetrievalResults } from './RetrievalResults'
import { ReconstructedSources } from './ReconstructedSources'
import './retrieval-page.css'

const descriptions: Record<RetrievalMethod, string> = {
  embedded: 'Search sections by embedding similarity.',
  hierarchical: 'Use the language model to rank knowledge and section metadata.',
  'vector-conditioned':
    'Shortlist files with embeddings, then rank their sections with the language model.',
  agreement: 'Compare embedded and hierarchical retrieval, showing where their results agree.'
}

function OperationStatus({
  operation,
  onCancel
}: {
  operation: RetrievalOperation
  onCancel: () => void
}): React.JSX.Element {
  return (
    <div className="retrieval-page__operation">
      <RetrievalProgress key={operation.id} operation={operation} />
      {operation.error && <p role="alert">{operation.error}</p>}
      {taskIsActive(operation) && (
        <div className="retrieval-page__actions">
          <button type="button" disabled={operation.cancelling} onClick={onCancel}>
            {operation.cancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        </div>
      )}
    </div>
  )
}

export function RetrievalPage({
  tabId,
  connected,
  workspace
}: {
  tabId: string
  connected: boolean
  workspace?: RetrievalWorkspace
}): React.JSX.Element {
  const [method, setMethod] = useState<RetrievalMethod>('embedded')
  const [query, setQuery] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const { retrieval, reconstruction } = workspace ?? {}
  const busy = submitting || taskIsActive(retrieval) || taskIsActive(reconstruction)

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy || !connected) return
    setError('')
    try {
      const form = new FormData(event.currentTarget)
      const selections = JSON.parse(String(form.get('scope-selections') ?? '[]'))
      if (form.get('scope-mode') === 'selected' && !selections.length)
        throw new Error('Select at least one knowledge or file, or choose All.')
      const options: RetrievalInput['options'] = {}
      for (const name of retrievalOptionNames[method]) {
        const value = String(form.get(name) ?? '').trim()
        if (value) options[name] = name === 'full_retrieval' ? value === 'true' : Number(value)
      }
      const input = validateRetrievalInput({ method, query, selections, options })
      setSubmitting(true)
      await window.api.retrieve(tabId, input)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSubmitting(false)
    }
  }
  async function reconstruct(references: EvidenceReference[]): Promise<void> {
    if (busy) return
    setError('')
    setSubmitting(true)
    try {
      await window.api.reconstruct(tabId, references)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSubmitting(false)
    }
  }
  function cancel(): void {
    void window.api.cancelRetrieval(tabId).catch((failure) => setError(errorMessage(failure)))
  }

  return (
    <div className="retrieval-page">
      <header>
        <h2>Retrieve</h2>
        <p className="retrieval-page__muted">
          Search your documents and reconstruct the sources behind the results.
        </p>
      </header>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={!connected || busy}>
          <ModelSelect
            label="Method"
            value={method}
            options={(Object.entries(retrievalMethods) as [RetrievalMethod, string][]).map(
              ([value, label]) => ({ value, label })
            )}
            onChange={setMethod}
          />
          <p className="retrieval-page__muted">{descriptions[method]}</p>
          <label className="retrieval-page__query">
            Query
            <textarea
              required
              maxLength={32768}
              rows={3}
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="What would you like to find in your documents?"
            />
          </label>
          <section className="retrieval-page__scope" aria-label="Scope">
            <h3>Scope</h3>
            <DocumentScope />
          </section>
          <RetrievalOptions method={method} connected={connected} />
          <div className="retrieval-page__actions">
            <button type="submit" disabled={!query.trim() || !connected || busy}>
              {taskIsActive(retrieval) ? 'Retrieving…' : 'Retrieve'}
            </button>
          </div>
        </fieldset>
      </form>
      {!connected && <p role="status">Connect to RAVEN to run retrieval.</p>}
      {error && <p role="alert">{error}</p>}
      {retrieval && <OperationStatus operation={retrieval} onCancel={cancel} />}
      <div className="retrieval-page__outputs">
        {retrieval?.status === 'completed' && retrieval.result && (
          <>
            <p className="retrieval-page__muted">
              Results for “{retrieval.input?.query}” ·{' '}
              {retrievalMethods[retrieval.input?.method ?? 'embedded']}
            </p>
            <RetrievalResults
              key={retrieval.id}
              result={retrieval.result}
              busy={busy}
              connected={connected}
              onReconstruct={(references) => void reconstruct(references)}
            />
          </>
        )}
        {reconstruction && <OperationStatus operation={reconstruction} onCancel={cancel} />}
        {reconstruction?.status === 'completed' && reconstruction.files && (
          <ReconstructedSources files={reconstruction.files} />
        )}
      </div>
    </div>
  )
}
