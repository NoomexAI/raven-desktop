import { useEffect, useState } from 'react'
import type { ConfigurationValues, RuntimeSettings } from '../../../shared/configuration'
import type { RetrievalMethod } from '../../../shared/retrieval'
import { retrievalOptionNames } from '../../../shared/retrieval-input'
import { errorMessage } from '../backend/errorMessage'
import { ModelSelect } from './ModelSelect'
import { useToolState } from '../workspace/tool-state-context'

const definitions: Record<string, { label: string; runtime: string; tooltip: string }> = {
  top_k: {
    label: 'Results',
    runtime: 'retrieval_top_k',
    tooltip: 'Maximum number of returned sections.'
  },
  top_k_section: {
    label: 'Sections',
    runtime: 'retrieval_top_k',
    tooltip: 'Maximum number of ranked sections.'
  },
  top_k_sections: {
    label: 'Sections',
    runtime: 'retrieval_top_k',
    tooltip: 'Maximum number of ranked sections.'
  },
  top_k_knowledge: {
    label: 'Knowledges',
    runtime: 'retrieval_top_k_knowledge',
    tooltip: 'Number of knowledges shortlisted for metadata ranking.'
  },
  top_k_files: {
    label: 'Files',
    runtime: 'retrieval_top_k_files',
    tooltip: 'Number of files shortlisted by embedding similarity.'
  },
  max_per_read: {
    label: 'Candidates per read',
    runtime: 'retrieval_max_per_read',
    tooltip: 'Maximum candidate metadata records scored in each model read.'
  },
  anchor_count: {
    label: 'Anchors',
    runtime: 'retrieval_anchor_count',
    tooltip: 'Previously scored anchors supplied to subsequent model reads. Zero omits anchors.'
  }
}

function FullRetrievalOption({ runtime }: { runtime?: RuntimeSettings }): React.JSX.Element {
  const { state, updateForm } = useToolState()
  const [value, setValue] = useState(state.form?.options?.full_retrieval ?? '')
  return (
    <div data-tooltip="Rank across the full scope instead of shortlisting knowledges first.">
      <ModelSelect
        label="Full retrieval"
        name="full_retrieval"
        value={value}
        onChange={(value) => {
          setValue(value)
          updateForm({ options: { ...state.form?.options, full_retrieval: value } })
        }}
        options={[
          {
            value: '',
            label: `Runtime default${runtime ? ` (${runtime.full_retrieval ? 'on' : 'off'})` : ''}`
          },
          { value: 'true', label: 'On' },
          { value: 'false', label: 'Off' }
        ]}
      />
    </div>
  )
}

export function RetrievalOptions({
  method,
  connected
}: {
  method: RetrievalMethod
  connected: boolean
}): React.JSX.Element {
  const { state, updateForm } = useToolState()
  const [runtime, setRuntime] = useState<RuntimeSettings>()
  const [system, setSystem] = useState<ConfigurationValues>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!connected) return
    let current = true
    void Promise.all([window.api.getRuntimeSettings(), window.api.getSystemSettings()]).then(
      ([settings, limits]) => {
        if (current) {
          setRuntime(settings)
          setSystem(limits.active)
          setError('')
        }
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected])
  return (
    <section className="retrieval-options" aria-label="Options">
      <h3>
        Options <span>Uses runtime defaults unless overridden</span>
      </h3>
      {error && <p role="alert">Could not load defaults: {error}</p>}
      <div className="retrieval-options__fields" key={method}>
        {retrievalOptionNames[method].map((name) =>
          name === 'full_retrieval' ? (
            <FullRetrievalOption key={name} runtime={runtime} />
          ) : (
            <label
              key={name}
              data-tooltip={`${definitions[name].tooltip}${name.startsWith('top_k') ? ' Capped by Max retrieval top k (max_retrieval_top_k) in System settings.' : ''}`}
            >
              <span>{definitions[name].label}</span>
              <input
                type="number"
                name={name}
                defaultValue={state.form?.options?.[name] ?? ''}
                onChange={(event) =>
                  updateForm({ options: { ...state.form?.options, [name]: event.target.value } })
                }
                min={name === 'anchor_count' ? 0 : 1}
                max={
                  name.startsWith('top_k')
                    ? Number(system?.max_retrieval_top_k ?? Number.MAX_SAFE_INTEGER)
                    : Number.MAX_SAFE_INTEGER
                }
                step={1}
                placeholder={
                  runtime ? `Default: ${runtime[definitions[name].runtime]}` : 'Runtime default'
                }
                onInput={(event) => {
                  const input = event.currentTarget
                  input.setCustomValidity(
                    input.validity.rangeOverflow && name.startsWith('top_k')
                      ? `Cannot exceed Max retrieval top k (max_retrieval_top_k) in System settings, currently ${system?.max_retrieval_top_k}.`
                      : ''
                  )
                }}
              />
            </label>
          )
        )}
      </div>
    </section>
  )
}
