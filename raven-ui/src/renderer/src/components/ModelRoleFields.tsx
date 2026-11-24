import { useEffect, useState } from 'react'
import type { LiteLLMCatalog, ModelPair, ModelStatus } from '../../../shared/backend'
import { liteLLMOptions, ollamaOptions } from '../../../shared/modelOptions'
import { ModelSelect } from './ModelSelect'
import { modelOptionDescriptions } from './model-field-descriptions'
import { ollamaDefaultPlaceholder, type OllamaModelDefaults } from '../../../shared/model-defaults'

function FieldInfo({
  title,
  description
}: {
  title: string
  description: string
}): React.JSX.Element {
  return (
    <span className="model-field-info">
      <span>{title}</span>
      <small>{description}</small>
    </span>
  )
}

type Source = 'ollama' | 'litellm'
type Credential = 'environment' | 'session'
const custom = '$custom'

const sources = [
  { value: 'ollama', label: 'Ollama' },
  { value: 'litellm', label: 'LiteLLM' }
] as const
const credentials = [
  { value: 'environment', label: 'Environment variable' },
  { value: 'session', label: 'Enter a key for this session' }
] as const
const memoryMappingChoices = [
  { value: '', label: 'Model default' },
  { value: 'true', label: 'Enabled' },
  { value: 'false', label: 'Disabled' }
] as const
type MemoryMappingChoice = (typeof memoryMappingChoices)[number]['value']

export function ModelRoleFields({
  role,
  active,
  ollamaModels,
  liteLLMModels,
  defaultsRevision = 0,
  disabled
}: {
  role: keyof ModelPair
  active?: ModelStatus['models'][keyof ModelPair]
  ollamaModels: string[]
  liteLLMModels?: LiteLLMCatalog[keyof ModelPair]
  defaultsRevision?: number
  disabled: boolean
}): React.JSX.Element {
  const [sourceChoice, setSourceChoice] = useState<Source>()
  const [ollamaChoice, setOllamaChoice] = useState<string>()
  const [cloudChoice, setCloudChoice] = useState<string>()
  const [providerChoice, setProviderChoice] = useState<string>()
  const [customProvider, setCustomProvider] = useState<boolean>()
  const [customModel, setCustomModel] = useState<boolean>()
  const [credential, setCredential] = useState<Credential>('environment')
  const [memoryMapping, setMemoryMapping] = useState<MemoryMappingChoice>('')
  const isActiveOllama = active?.provider === 'ollama'
  const source = sourceChoice ?? (active && !isActiveOllama ? 'litellm' : 'ollama')
  const ollamaModel = ollamaChoice ?? (isActiveOllama ? active.model : '')
  const [inspected, setInspected] = useState<{ model: string; defaults: OllamaModelDefaults }>()
  useEffect(() => {
    if (source !== 'ollama' || !ollamaModel) return
    let current = true
    void window.api.getOllamaModelDefaults(ollamaModel).then(
      (defaults) => {
        if (current) setInspected({ model: ollamaModel, defaults })
      },
      () => undefined
    )
    return () => {
      current = false
    }
  }, [source, ollamaModel, defaultsRevision])
  const defaults = inspected?.model === ollamaModel ? inspected.defaults : undefined
  const cloudModel = cloudChoice ?? (active && !isActiveOllama ? active.model : '')
  const provider = providerChoice ?? (active && !isActiveOllama ? active.provider : '')
  const field = (name: string): string => `${role}.${name}`
  const providers = Object.keys(liteLLMModels ?? {}).sort()
  const manualProvider =
    !providers.length || (customProvider ?? (!!provider && !providers.includes(provider)))
  const providerModels =
    !manualProvider && provider && liteLLMModels && Object.hasOwn(liteLLMModels, provider)
      ? liteLLMModels[provider]
      : []
  const manualModel =
    manualProvider ||
    (customModel ?? (!!cloudModel && !providerModels.some(({ id }) => id === cloudModel)))

  return (
    <fieldset className="model-role" data-source={source} disabled={disabled}>
      <legend>{role === 'llm' ? 'Language model' : 'Embedding model'}</legend>
      <ModelSelect<Source>
        label="Provider"
        description="Choose Ollama for local models or LiteLLM for a supported provider."
        name={field('source')}
        value={source}
        options={sources}
        onChange={setSourceChoice}
      />
      {source === 'ollama' ? (
        <ModelSelect
          label="Model"
          description={
            role === 'llm'
              ? 'Choose an installed language model for the agent and model-based retrieval.'
              : 'Choose an installed embedding model for indexing and similarity search.'
          }
          name={field('model')}
          value={ollamaModel}
          placeholder="Choose an installed model"
          options={ollamaModels.map((model) => ({ value: model, label: model }))}
          onChange={setOllamaChoice}
        />
      ) : (
        <>
          <div className="model-role__group">
            {providers.length > 0 && (
              <ModelSelect
                label="LiteLLM provider"
                description="Select the service that will handle model requests."
                name={manualProvider ? undefined : field('provider')}
                value={manualProvider ? custom : provider}
                placeholder="Choose a provider"
                options={[
                  ...providers.map((value) => ({ value, label: value })),
                  { value: custom, label: 'Custom provider' }
                ]}
                searchable
                onChange={(value) => {
                  setCustomProvider(value === custom)
                  setProviderChoice(value === custom ? '' : value)
                  setCloudChoice('')
                  setCustomModel(undefined)
                }}
              />
            )}
            {manualProvider && (
              <label>
                <FieldInfo
                  title={providers.length ? 'Custom provider ID' : 'LiteLLM provider'}
                  description="Enter the provider identifier recognized by LiteLLM."
                />
                <input
                  name={field('provider')}
                  required
                  pattern="[A-Za-z0-9_\-]+"
                  placeholder="openai"
                  value={provider}
                  onChange={(event) => setProviderChoice(event.currentTarget.value)}
                />
              </label>
            )}
            {!manualProvider && provider && (
              <ModelSelect
                label="Model"
                description={
                  role === 'llm'
                    ? 'Choose the language model used by this provider.'
                    : 'Choose the embedding model used by this provider.'
                }
                name={manualModel ? undefined : field('model')}
                value={manualModel ? custom : cloudModel}
                placeholder="Choose a model"
                options={[
                  ...providerModels.map(({ id, toolCalling }) => ({
                    value: id,
                    label: toolCalling ? `${id} · Tools` : id
                  })),
                  { value: custom, label: 'Custom model' }
                ]}
                searchable
                onChange={(value) => {
                  setCustomModel(value === custom)
                  setCloudChoice(value === custom ? '' : value)
                }}
              />
            )}
            {manualModel && (
              <label>
                <FieldInfo
                  title={manualProvider ? 'Model' : 'Custom model ID'}
                  description="Enter the model identifier accepted by the selected provider."
                />
                <input
                  name={field('model')}
                  required
                  value={cloudModel}
                  onChange={(event) => setCloudChoice(event.currentTarget.value)}
                />
              </label>
            )}
          </div>
          <div className="model-role__group">
            <ModelSelect<Credential>
              label="Credentials"
              description="Choose how Raven obtains the provider’s API key."
              value={credential}
              options={credentials}
              onChange={setCredential}
            />
            {credential === 'environment' ? (
              <label>
                <FieldInfo
                  title="API key reference"
                  description="Name of an environment variable containing your API key."
                />
                <input
                  name={field('ref')}
                  pattern="[A-Za-z_][A-Za-z0-9_]*"
                  placeholder="OPENAI_API_KEY"
                  spellCheck={false}
                />
              </label>
            ) : (
              <label>
                <FieldInfo
                  title="API key"
                  description="Provide a key for this session. It is not saved in app preferences."
                />
                <input name={field('key')} type="password" required autoComplete="off" />
              </label>
            )}
          </div>
        </>
      )}
      <details key={source}>
        <summary>Advanced options</summary>
        {(source === 'ollama' ? ollamaOptions : liteLLMOptions)[role].map(
          ({ name, label, min, max, step, placeholder }) => (
            <label key={name}>
              <FieldInfo
                title={label}
                description={
                  modelOptionDescriptions[name] ??
                  'Leave blank to use the provider or model default.'
                }
              />
              <input
                name={field(name)}
                type="number"
                min={min}
                max={max}
                step={step}
                placeholder={
                  source === 'ollama' ? ollamaDefaultPlaceholder(name, role, defaults) : placeholder
                }
              />
            </label>
          )
        )}
        {source === 'ollama' ? (
          <>
            <ModelSelect
              label="Memory mapping"
              description="Control whether Ollama loads model weights using memory mapping."
              name={field('use_mmap')}
              value={memoryMapping}
              options={memoryMappingChoices.map((choice) =>
                choice.value === ''
                  ? {
                      ...choice,
                      label:
                        typeof defaults?.parameters.use_mmap === 'boolean'
                          ? `Model default (${defaults.parameters.use_mmap ? 'enabled' : 'disabled'})`
                          : defaults
                            ? 'Automatic (Ollama)'
                            : choice.label
                    }
                  : choice
              )}
              onChange={setMemoryMapping}
            />
            {role === 'llm' && (
              <label>
                <FieldInfo
                  title="Stop sequences"
                  description="Stop generation when one of these sequences appears. Enter one per line."
                />
                <textarea
                  name={field('stop')}
                  rows={3}
                  placeholder={
                    Array.isArray(defaults?.parameters.stop) && defaults.parameters.stop.length
                      ? `Model default:\n${defaults.parameters.stop.join('\n')}`
                      : 'One sequence per line'
                  }
                />
              </label>
            )}
          </>
        ) : (
          <label>
            <FieldInfo
              title="API base URL"
              description="Override the provider endpoint, or leave blank to use its default."
            />
            <input
              name={field('api_base')}
              type="url"
              placeholder="Provider default"
              spellCheck={false}
            />
          </label>
        )}
      </details>
    </fieldset>
  )
}
