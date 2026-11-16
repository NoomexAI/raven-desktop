import { useState } from 'react'
import type { LiteLLMCatalog, ModelPair, ModelStatus } from '../../../shared/backend'
import { liteLLMOptions, ollamaOptions } from '../../../shared/modelOptions'
import { ModelSelect } from './ModelSelect'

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
  disabled
}: {
  role: keyof ModelPair
  active?: ModelStatus['models'][keyof ModelPair]
  ollamaModels: string[]
  liteLLMModels?: LiteLLMCatalog[keyof ModelPair]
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
        name={field('source')}
        value={source}
        options={sources}
        onChange={setSourceChoice}
      />
      {source === 'ollama' ? (
        <ModelSelect
          label="Model"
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
                {providers.length ? 'Custom provider ID' : 'LiteLLM provider'}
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
                {manualProvider ? 'Model' : 'Custom model ID'}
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
              value={credential}
              options={credentials}
              onChange={setCredential}
            />
            {credential === 'environment' ? (
              <label>
                API key reference
                <input
                  name={field('ref')}
                  pattern="[A-Za-z_][A-Za-z0-9_]*"
                  placeholder="OPENAI_API_KEY"
                  spellCheck={false}
                />
              </label>
            ) : (
              <label>
                API key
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
              {label}
              <input
                name={field(name)}
                type="number"
                min={min}
                max={max}
                step={step}
                placeholder={placeholder}
              />
            </label>
          )
        )}
        {source === 'ollama' ? (
          <>
            <ModelSelect
              label="Memory mapping"
              name={field('use_mmap')}
              value={memoryMapping}
              options={memoryMappingChoices}
              onChange={setMemoryMapping}
            />
            {role === 'llm' && (
              <label>
                Stop sequences
                <textarea name={field('stop')} rows={3} placeholder="One sequence per line" />
              </label>
            )}
          </>
        ) : (
          <label>
            API base URL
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
