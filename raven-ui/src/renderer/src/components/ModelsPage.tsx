import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ModelConfigurationEvents } from './ModelConfigurationEvents'
import type { LiteLLMCatalog, ModelPair, ModelSpecInput } from '../../../shared/backend'
import { liteLLMOptions, ollamaOptions } from '../../../shared/modelOptions'
import type { ModelConfiguration } from '../backend/useModels'
import { errorMessage } from '../backend/errorMessage'
import { ModelRoleFields } from './ModelRoleFields'
import './models-page.css'

type Catalog =
  | { state: 'checking' }
  | { state: 'available'; models: string[]; capabilities: Record<string, string[]> }
  | { state: 'unavailable'; message: string }

const roles = ['llm', 'embedding'] as const

function readModel(form: FormData, role: keyof ModelPair): ModelSpecInput {
  const get = (field: string): string => String(form.get(`${role}.${field}`) ?? '').trim()
  const model = get('model')
  const usesOllama = get('source') === 'ollama'
  const options: NonNullable<ModelSpecInput['options']> = {}
  for (const { name } of (usesOllama ? ollamaOptions : liteLLMOptions)[role]) {
    const value = get(name)
    if (value) options[name] = Number(value)
  }
  if (usesOllama) {
    const memoryMapping = get('use_mmap')
    if (memoryMapping) options.use_mmap = memoryMapping === 'true'
    const stop = String(form.get(`${role}.stop`) ?? '')
      .split(/\r?\n/)
      .filter((line) => line.length)
    if (stop.length) options.stop = stop
    return { provider: 'ollama', model, options }
  }
  return {
    provider: get('provider'),
    model,
    apiKey: get('key') || undefined,
    apiKeyRef: get('ref') || undefined,
    apiBase: get('api_base') || undefined,
    options
  }
}

export function ModelsPage({
  connected,
  configuration,
  layout = 'columns'
}: {
  connected: boolean
  configuration: ModelConfiguration
  layout?: 'columns' | 'rows'
}): React.JSX.Element {
  const [catalog, setCatalog] = useState<Catalog>({ state: 'checking' })
  const [revision, setRevision] = useState(0)
  const [liteLLMCatalog, setLiteLLMCatalog] = useState<LiteLLMCatalog>()
  const [selectionError, setSelectionError] = useState('')
  const { status, checking, applying, error, task, refresh, apply } = configuration
  const page = useRef<HTMLElement>(null)
  const revealProgress = useRef(false)

  useLayoutEffect(() => {
    if (!revealProgress.current || (!applying && !error)) return
    revealProgress.current = false
    if (applying) {
      const progress = page.current?.querySelector('[role="progressbar"]')
      progress?.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth'
      })
    }
  }, [applying, error])

  useEffect(() => {
    if (!connected) return
    let active = true
    void window.api.getLiteLLMCatalog().then(
      (models) => {
        if (active) setLiteLLMCatalog(models)
      },
      () => {
        if (active) setLiteLLMCatalog(undefined)
      }
    )
    void window.api.listOllamaModels().then(
      async (models) => {
        const capabilities: Record<string, string[]> = {}
        for (let index = 0; index < models.length && active; index += 4) {
          await Promise.all(
            models.slice(index, index + 4).map(async (model) => {
              capabilities[model] = await window.api
                .getOllamaModelCapabilities(model)
                .catch(() => [])
            })
          )
        }
        if (active) setCatalog({ state: 'available', models, capabilities })
      },
      (failure) => {
        if (active) setCatalog({ state: 'unavailable', message: errorMessage(failure) })
      }
    )
    return () => {
      active = false
    }
  }, [connected, revision])

  const catalogLabel = !connected
    ? 'Waiting for RAVEN'
    : catalog.state === 'checking'
      ? 'Checking Ollama…'
      : catalog.state === 'unavailable'
        ? 'Ollama unavailable'
        : catalog.models.length
          ? `Ollama connected · ${catalog.models.length} installed`
          : 'Ollama connected · No models installed'

  return (
    <section
      className={layout === 'rows' ? 'models-page models-page--rows' : 'models-page'}
      aria-label="Model configuration"
      ref={page}
    >
      <div className="models-page__header">
        <p role="status">{catalogLabel}</p>
        <button
          type="button"
          disabled={!connected || catalog.state === 'checking' || checking || applying}
          onClick={() => {
            setCatalog({ state: 'checking' })
            setRevision((current) => current + 1)
            void refresh()
          }}
        >
          Refresh
        </button>
      </div>
      {connected && catalog.state === 'unavailable' && <p role="alert">{catalog.message}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!connected || applying || checking) return
          const form = event.currentTarget
          const fields = new FormData(form)
          const pair = { llm: readModel(fields, 'llm'), embedding: readModel(fields, 'embedding') }
          const missing = roles.find(
            (role) =>
              pair[role].provider === 'ollama' &&
              (catalog.state !== 'available' ||
                !catalog.models.includes(pair[role].model) ||
                (catalog.capabilities[pair[role].model]?.length > 0 &&
                  !catalog.capabilities[pair[role].model].includes(
                    role === 'llm' ? 'completion' : 'embedding'
                  )))
          )
          if (missing) {
            setSelectionError(
              `Choose an installed Ollama ${missing === 'llm' ? 'language' : 'embedding'} model.`
            )
            form.querySelector<HTMLButtonElement>(`[data-picker-for="${missing}.model"]`)?.focus()
            return
          }
          const missingLiteLLM = roles.find((role) => !pair[role].provider || !pair[role].model)
          if (missingLiteLLM) {
            const role = missingLiteLLM === 'llm' ? 'language' : 'embedding'
            setSelectionError(`Choose a LiteLLM provider and ${role} model.`)
            const field = pair[missingLiteLLM].provider ? 'model' : 'provider'
            form
              .querySelector<HTMLButtonElement>(`[data-picker-for="${missingLiteLLM}.${field}"]`)
              ?.focus()
            return
          }
          setSelectionError('')
          revealProgress.current = true
          void apply(pair)
          for (const input of form.querySelectorAll<HTMLInputElement>('input[type="password"]')) {
            input.value = ''
          }
        }}
      >
        <div className="models-page__roles">
          {roles.map((role) => (
            <ModelRoleFields
              key={role}
              role={role}
              defaultsRevision={revision}
              active={status?.models[role]}
              ollamaModels={
                catalog.state === 'available'
                  ? catalog.models.filter(
                      (model) =>
                        !catalog.capabilities[model]?.length ||
                        catalog.capabilities[model].includes(
                          role === 'llm' ? 'completion' : 'embedding'
                        )
                    )
                  : []
              }
              liteLLMModels={liteLLMCatalog?.[role]}
              disabled={!connected || applying || checking}
            />
          ))}
        </div>
        <div className="models-page__actions">
          <p role="status">
            {status?.models_loaded && status.models.llm && status.models.embedding ? (
              <>
                <strong className="models-page__active-label">Active</strong>{' '}
                {status.models.llm.model} · {status.models.embedding.model}
              </>
            ) : (
              'No active model pair'
            )}
          </p>
          {!applying && (
            <button type="submit" disabled={!connected || checking}>
              Apply model pair
            </button>
          )}
        </div>
      </form>
      {(selectionError || error) && <p role="alert">{selectionError || error}</p>}
      {task && <ModelConfigurationEvents task={task} />}
    </section>
  )
}
