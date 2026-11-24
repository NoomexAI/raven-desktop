export type OllamaModelDefaults = {
  parameters: Record<string, number | boolean | string[]>
  contextWindow?: number
}

export function parseOllamaModelDefaults(value: {
  parameters?: unknown
  model_info?: unknown
}): OllamaModelDefaults {
  const parameters: OllamaModelDefaults['parameters'] = {}
  if (typeof value.parameters === 'string') {
    for (const line of value.parameters.split(/\r?\n/)) {
      const match = line.trim().match(/^(\w+)\s+(.+)$/)
      if (!match) continue
      const [, name, text] = match
      if (name === 'stop') {
        try {
          const stop: unknown = JSON.parse(text)
          if (typeof stop === 'string')
            parameters.stop = [...(Array.isArray(parameters.stop) ? parameters.stop : []), stop]
        } catch {
          /* Unquoted or invalid stop strings are not used as placeholder values. */
        }
      } else if (text === 'true' || text === 'false') parameters[name] = text === 'true'
      else if (
        /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) &&
        Number.isFinite(Number(text))
      )
        parameters[name] = Number(text)
    }
  }
  const info = value.model_info && typeof value.model_info === 'object' ? value.model_info : {}
  const context = Object.entries(info).find(
    ([key, value]) =>
      key.includes('context_length') &&
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value > 0
  )?.[1]
  return { parameters, ...(typeof context === 'number' ? { contextWindow: context } : {}) }
}

// Model-specific parameters override these documented Ollama sampling fallbacks.
// Hardware-dependent and version-dependent defaults are deliberately not guessed.
const samplingDefaults: Record<string, number> = {
  temperature: 0.8,
  top_k: 40,
  top_p: 0.9,
  min_p: 0,
  num_predict: -1,
  repeat_last_n: 64,
  presence_penalty: 0,
  frequency_penalty: 0
}
export function ollamaDefaultPlaceholder(
  name: string,
  role: 'llm' | 'embedding',
  defaults?: OllamaModelDefaults
): string {
  const value =
    name === 'num_ctx' && role === 'llm' && defaults?.contextWindow !== undefined
      ? defaults.contextWindow
      : defaults?.parameters[name]
  if (typeof value === 'number')
    return `Model default (${value}${name === 'num_predict' && value === -1 ? ' · unlimited' : ''})`
  if (!defaults) return 'Model default'
  if (Object.hasOwn(samplingDefaults, name)) {
    const fallback = samplingDefaults[name]
    return `Ollama default (${fallback}${name === 'num_predict' ? ' · unlimited' : ''})`
  }
  if (
    ['num_ctx', 'num_thread', 'num_gpu', 'main_gpu', 'num_batch', 'num_keep', 'seed'].includes(name)
  )
    return 'Automatic (Ollama)'
  return 'Ollama default (not reported)'
}
