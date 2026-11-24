import { useEffect, useRef, useState, useMemo } from 'react'
import type { Knowledge, KnowledgeFile, RetrievalSelection } from '../../../shared/backend'
import { useToolState } from '../workspace/tool-state-context'
import { errorMessage } from '../backend/errorMessage'

type SelectedSources = Map<string, Map<string, string> | null>
type FileResult = KnowledgeFile[] | string

function ScopeFiles({
  knowledge,
  result,
  term,
  selection,
  onSelect
}: {
  knowledge: string
  result?: FileResult
  term: string
  selection: Map<string, string> | null | undefined
  onSelect: (id: string, name: string, checked: boolean) => void
}): React.JSX.Element {
  if (typeof result === 'string') return <p role="alert">{result}</p>
  if (!result) return <p role="status">Loading files…</p>
  if (!result.length) return <p>No files yet.</p>
  const files = result.filter(({ file_name }) => file_name.toLocaleLowerCase().includes(term))
  if (!files.length) return <p>No matching files.</p>

  return (
    <ul className="resource-card__file-list" aria-label={`Files in ${knowledge}`} tabIndex={0}>
      {files.map(({ file_id, file_name }) => (
        <li key={file_id}>
          <label>
            <input
              type="checkbox"
              checked={selection === null || (selection?.has(file_id) ?? false)}
              disabled={selection === null}
              onChange={(event) => onSelect(file_id, file_name, event.currentTarget.checked)}
            />
            <span data-tooltip={file_name}>{file_name}</span>
          </label>
        </li>
      ))}
    </ul>
  )
}

function ScopeSources({
  connected,
  all,
  selected,
  setSelected,
  term
}: {
  connected: boolean
  all: boolean
  selected: SelectedSources
  setSelected: React.Dispatch<React.SetStateAction<SelectedSources>>
  term: string
}): React.JSX.Element {
  const [knowledges, setKnowledges] = useState<Knowledge[]>()
  const [expanded, setExpanded] = useState<string>()
  const [error, setError] = useState('')
  const [results, setResults] = useState(() => new Map<string, FileResult>())
  const requests = useRef(new Map<string, Promise<FileResult>>())
  const searching = Boolean(term)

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

  useEffect(() => {
    if (!connected) return
    let current = true
    const names = searching
      ? [
          ...new Set([
            ...(expanded ? [expanded] : []),
            ...(knowledges ?? []).map(({ name }) => name)
          ])
        ]
      : expanded
        ? [expanded]
        : []
    const cache = requests.current
    async function load(): Promise<void> {
      for (let offset = 0; current && offset < names.length; offset += 4) {
        const batch = await Promise.all(
          names.slice(offset, offset + 4).map(async (name) => {
            let request = cache.get(name)
            if (!request) {
              request = window.api.listKnowledgeFiles(name).catch(errorMessage)
              cache.set(name, request)
            }
            return [name, await request] as const
          })
        )
        if (current) setResults((previous) => new Map([...previous, ...batch]))
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [connected, expanded, knowledges, searching])

  if (!connected) return <p role="status">Waiting for RAVEN…</p>
  if (error) return <p role="alert">{error}</p>
  if (!knowledges) return <p role="status">Loading knowledges…</p>
  if (!knowledges.length) return <p>No knowledges yet.</p>

  const visible = knowledges.flatMap(({ name }) => {
    const nameMatches = name.toLocaleLowerCase().includes(term)
    const files = results.get(name)
    const matches =
      searching && !nameMatches && Array.isArray(files)
        ? files.filter(({ file_name }) => file_name.toLocaleLowerCase().includes(term)).length
        : 0
    return nameMatches || matches ? [{ name, nameMatches, matches }] : []
  })
  const waiting = searching && knowledges.some(({ name }) => !results.has(name))
  const incomplete =
    searching && knowledges.some(({ name }) => typeof results.get(name) === 'string')

  return (
    <>
      {waiting && <p role="status">Searching filenames…</p>}
      {incomplete && <p role="status">Some filenames could not be searched.</p>}
      {!visible.length && !waiting && <p>No matching sources.</p>}
      <ul
        className="conversation-scope__sources"
        aria-label="Available sources"
        tabIndex={visible.length ? 0 : undefined}
      >
        {visible.map(({ name, nameMatches, matches }) => (
          <li key={name}>
            <label>
              <input
                type="checkbox"
                checked={all || selected.get(name) === null}
                disabled={all}
                onChange={(event) => {
                  const checked = event.currentTarget.checked
                  setSelected((current) => {
                    const next = new Map(current)
                    if (checked) next.set(name, null)
                    else next.delete(name)
                    return next
                  })
                }}
              />
              <span data-tooltip={name}>{name}</span>
            </label>
            <details
              open={expanded === name}
              onToggle={(event) => {
                const open = event.currentTarget.open
                setExpanded((current) => (open ? name : current === name ? undefined : current))
              }}
            >
              <summary>
                Files{!nameMatches ? ` (${matches} matching)` : ''}
                {selected.get(name)?.size ? ` (${selected.get(name)?.size} selected)` : ''}
              </summary>
              {expanded === name && (
                <ScopeFiles
                  knowledge={name}
                  result={results.get(name)}
                  term={nameMatches ? '' : term}
                  selection={all ? null : selected.get(name)}
                  onSelect={(id, fileName, checked) => {
                    setSelected((current) => {
                      if (current.get(name) === null) return current
                      const next = new Map(current)
                      const files = new Map(next.get(name) ?? [])
                      if (checked) files.set(id, fileName)
                      else files.delete(id)
                      if (files.size) next.set(name, files)
                      else next.delete(name)
                      return next
                    })
                  }}
                />
              )}
            </details>
          </li>
        ))}
      </ul>
    </>
  )
}

export function DocumentScope({ connected }: { connected: boolean }): React.JSX.Element {
  const { state, updateForm } = useToolState()
  const [all, setAll] = useState(state.form?.scope?.all ?? true)
  const [query, setQuery] = useState(state.form?.scope?.query ?? '')
  const [selected, setSelected] = useState<SelectedSources>(
    () =>
      new Map(
        (state.form?.scope?.selected ?? []).map(([knowledge, files]) => [
          knowledge,
          files === null ? null : new Map(files)
        ])
      )
  )
  const scope = useMemo(
    () => ({
      all,
      query,
      selected: [...selected].map(([knowledge, files]): [string, [string, string][] | null] => [
        knowledge,
        files === null ? null : [...files]
      ])
    }),
    [all, query, selected]
  )
  useEffect(() => {
    if (JSON.stringify(scope) !== JSON.stringify(state.form?.scope)) updateForm({ scope })
  }, [scope, state.form?.scope, updateForm])
  const selections: RetrievalSelection[] = !all
    ? [...selected].flatMap<RetrievalSelection>(([knowledge_name, files]) =>
        files === null
          ? [{ knowledge_name }]
          : [...files.keys()].map((file_id) => ({ knowledge_name, file_id }))
      )
    : []
  const summary = all
    ? 'All'
    : [...selected]
        .flatMap(([knowledge, files]) =>
          files === null ? [knowledge] : [...files.values()].map((name) => `${knowledge}/${name}`)
        )
        .join('\n')

  return (
    <div className="conversation-scope">
      <label>
        Search scope
        <input
          type="search"
          placeholder="Search knowledges or files"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        />
      </label>
      <label className="conversation-scope__all">
        <input
          type="checkbox"
          checked={all}
          onChange={(event) => {
            const checked = event.currentTarget.checked
            setAll(checked)
            if (checked) setSelected(new Map())
          }}
        />
        <span>All</span>
      </label>
      <input type="hidden" name="scope-mode" value={all ? 'all' : 'selected'} />
      <input type="hidden" name="scope-selections" value={JSON.stringify(selections)} />
      <ScopeSources
        key={String(connected)}
        connected={connected}
        all={all}
        selected={selected}
        setSelected={setSelected}
        term={query.trim().toLocaleLowerCase()}
      />
      <label>
        Scope
        <textarea
          value={summary}
          readOnly
          rows={Math.min(5, Math.max(2, summary.split('\n').length))}
          placeholder="No sources selected"
          className="conversation-scope__summary"
        />
      </label>
    </div>
  )
}

export { DocumentScope as ConversationScope }
