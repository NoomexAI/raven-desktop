import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { RetrievalSelection } from '../../../shared/backend'
import {
  scanDocuments,
  type FileHits,
  type FindOptions,
  type FindProgress,
  FIND_LIMIT
} from '../workspace/document-find'
import { createFindMatcher } from '../workspace/find-worker-client'
import { DocumentScope } from './ConversationScope'
import { FindResults } from './FindResults'
import './retrieval-page.css'
import './find-page.css'

export function FindPage({ connected }: { connected: boolean }): React.JSX.Element {
  const [results, setResults] = useState<FileHits[]>([])
  const [progress, setProgress] = useState<FindProgress>({ files: 0, sections: 0, matches: 0 })
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [options, setOptions] = useState<FindOptions>()
  const task = useRef<{ controller: AbortController; close: () => void } | undefined>(undefined)
  useEffect(
    () => () => {
      task.current?.controller.abort()
      task.current?.close()
    },
    []
  )

  function cancel(): void {
    task.current?.controller.abort()
    task.current?.close()
    task.current = undefined
    setRunning(false)
    setStatus('Cancelled — partial results retained.')
  }

  async function search(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const query = String(data.get('query') ?? '')
    const selections = JSON.parse(
      String(data.get('scope-selections') ?? '[]')
    ) as RetrievalSelection[]
    if (!query.trim()) {
      setStatus('Enter text to find.')
      return
    }
    if (data.get('scope-mode') === 'selected' && !selections.length) {
      setStatus('Select at least one source.')
      return
    }
    task.current?.controller.abort()
    task.current?.close()
    const nextOptions = {
      query,
      matchCase: data.has('match-case'),
      wholeWord: data.has('whole-word')
    }
    const controller = new AbortController()
    let matcher: ReturnType<typeof createFindMatcher>
    try {
      matcher = createFindMatcher(nextOptions)
    } catch (error) {
      setStatus(String(error))
      return
    }
    const current = { controller, close: matcher.close }
    task.current = current
    setRunning(true)
    setOptions(nextOptions)
    setResults([])
    setErrors([])
    setProgress({ files: 0, sections: 0, matches: 0 })
    setStatus('Searching…')
    const valid = (): boolean => task.current === current && !controller.signal.aborted
    try {
      const outcome = await scanDocuments(
        window.api,
        selections,
        controller.signal,
        matcher.match,
        (value) => {
          if (valid()) setProgress(value)
        },
        (value) => {
          if (valid())
            setResults((previous) => {
              const index = previous.findIndex(
                (file) => file.knowledge === value.knowledge && file.file === value.file
              )
              if (index < 0) return [...previous, value]
              return previous.map((file, i) =>
                i === index ? { ...file, hits: [...file.hits, ...value.hits] } : file
              )
            })
        },
        (message) => {
          if (valid()) setErrors((previous) => [...previous, message])
        }
      )
      if (valid())
        setStatus(
          outcome.limited
            ? `Stopped at ${FIND_LIMIT.toLocaleString()} matches. Narrow the scope or search text.`
            : 'Search finished.'
        )
    } catch (error) {
      if (valid()) {
        setStatus('Search stopped — partial results retained.')
        setErrors((previous) => [...previous, String(error)])
      }
    } finally {
      matcher.close()
      if (valid()) {
        task.current = undefined
        setRunning(false)
      }
    }
  }

  return (
    <div className="retrieval-page find-page">
      <header>
        <h2>Find in documents</h2>
        <p className="retrieval-page__muted">
          Find exact text in stored document sections. No model required.
        </p>
      </header>
      <form onSubmit={(event) => void search(event)}>
        <fieldset disabled={running || !connected}>
          <label className="retrieval-page__query">
            Find text
            <input name="query" type="search" required placeholder="Text to find" />
          </label>
          <div className="find-page__options">
            <label>
              <input name="match-case" type="checkbox" /> Match case
            </label>
            <label>
              <input name="whole-word" type="checkbox" /> Whole word
            </label>
          </div>
          <section className="retrieval-page__scope">
            <h3>Scope</h3>
            <DocumentScope connected={connected} />
          </section>
          <div className="retrieval-page__actions">
            <button type="submit">Find</button>
          </div>
        </fieldset>
      </form>
      {!connected && <p role="status">Connect to RAVEN to search documents.</p>}
      {status && (
        <div className="find-page__status" role="status">
          <div>
            <span>{status}</span>
            <small>
              {progress.files} files · {progress.sections} sections scanned
            </small>
          </div>
          {running && (
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          )}
        </div>
      )}
      {errors.length > 0 && (
        <details className="find-page__errors">
          <summary>Some sources could not be searched ({errors.length})</summary>
          {errors.map((error, index) => (
            <p key={index}>{error}</p>
          ))}
        </details>
      )}
      {options && results.length > 0 && <FindResults results={results} options={options} />}
      {options &&
        !running &&
        !results.length &&
        !errors.length &&
        status === 'Search finished.' && <p>No matches found.</p>}
    </div>
  )
}
