type NumericOption = {
  name: string
  label: string
  min?: number
  max?: number
  step: 1 | 'any'
  placeholder: string
  requestOption?: boolean
}

export const liteLLMOptions: Record<'llm' | 'embedding', readonly NumericOption[]> = {
  llm: [
    {
      name: 'temperature',
      label: 'Temperature',
      min: 0,
      max: 1,
      step: 'any',
      placeholder: '0.1 (default)'
    },
    {
      name: 'max_tokens',
      label: 'Max output tokens',
      min: 1,
      step: 1,
      placeholder: 'Backend default'
    },
    {
      name: 'top_p',
      label: 'Top P (if supported)',
      min: 0,
      max: 1,
      step: 'any',
      placeholder: 'Provider default',
      requestOption: true
    },
    { name: 'max_retries', label: 'Max attempts', min: 1, step: 1, placeholder: '10 (default)' },
    {
      name: 'timeout',
      label: 'Request timeout (seconds)',
      min: 1,
      step: 'any',
      placeholder: 'LiteLLM default',
      requestOption: true
    }
  ],
  embedding: [
    { name: 'embed_batch_size', label: 'Batch size', min: 1, step: 1, placeholder: '10 (default)' },
    {
      name: 'dimensions',
      label: 'Dimensions (if supported)',
      min: 1,
      step: 1,
      placeholder: 'Model default'
    },
    {
      name: 'timeout',
      label: 'Request timeout (seconds)',
      min: 1,
      step: 1,
      placeholder: '60 (default)'
    }
  ]
}

type ModelRole = keyof typeof liteLLMOptions

const ollamaRunnerOptions: readonly NumericOption[] = [
  { name: 'num_ctx', label: 'Context window', min: 1, step: 1, placeholder: 'Model default' },
  { name: 'num_batch', label: 'Batch size', min: 1, step: 1, placeholder: 'Model default' },
  { name: 'num_thread', label: 'CPU threads', step: 1, placeholder: 'Model default' },
  { name: 'num_gpu', label: 'GPU layers', step: 1, placeholder: 'Model default' },
  { name: 'main_gpu', label: 'Main GPU index', step: 1, placeholder: 'Model default' }
]

export const ollamaOptions: Record<ModelRole, readonly NumericOption[]> = {
  llm: [
    { name: 'temperature', label: 'Temperature', step: 'any', placeholder: 'Model default' },
    { name: 'num_predict', label: 'Max output tokens', step: 1, placeholder: 'Model default' },
    { name: 'top_k', label: 'Top K', step: 1, placeholder: 'Model default' },
    { name: 'top_p', label: 'Top P', step: 'any', placeholder: 'Model default' },
    { name: 'min_p', label: 'Min P', step: 'any', placeholder: 'Model default' },
    { name: 'seed', label: 'Seed', step: 1, placeholder: 'Model default' },
    { name: 'num_keep', label: 'Prompt tokens to keep', step: 1, placeholder: 'Model default' },
    { name: 'repeat_last_n', label: 'Repetition window', step: 1, placeholder: 'Model default' },
    {
      name: 'repeat_penalty',
      label: 'Repetition penalty',
      step: 'any',
      placeholder: 'Model default'
    },
    {
      name: 'presence_penalty',
      label: 'Presence penalty',
      step: 'any',
      placeholder: 'Model default'
    },
    {
      name: 'frequency_penalty',
      label: 'Frequency penalty',
      step: 'any',
      placeholder: 'Model default'
    },
    ...ollamaRunnerOptions
  ],
  embedding: ollamaRunnerOptions
}

function optionEntries(options: unknown): [string, unknown][] {
  if (options === undefined) return []
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Check the advanced options for each model.')
  }
  return Object.entries(options)
}

function validateNumericOption(
  definitions: readonly NumericOption[],
  name: string,
  value: unknown
): { option: NumericOption; value: number } {
  const option = definitions.find((entry) => entry.name === name)
  if (
    !option ||
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    (option.min !== undefined && value < option.min) ||
    (option.max !== undefined && value > option.max) ||
    (option.step === 1 && !Number.isSafeInteger(value))
  ) {
    throw new Error(`Check the value for ${option?.label ?? 'the advanced option'}.`)
  }
  return { option, value }
}

export function toOllamaOptions(role: ModelRole, options: unknown): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [name, value] of optionEntries(options)) {
    if (name === 'use_mmap' && typeof value === 'boolean') {
      result[name] = value
    } else if (
      name === 'stop' &&
      role === 'llm' &&
      Array.isArray(value) &&
      value.every((entry) => typeof entry === 'string')
    ) {
      result[name] = value
    } else {
      result[name] = validateNumericOption(ollamaOptions[role], name, value).value
    }
  }
  return result
}

export function toLiteLLMOptions(
  role: ModelRole,
  options: unknown,
  apiBase: unknown
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  const request: Record<string, number> = {}

  for (const [name, raw] of optionEntries(options)) {
    const { option, value } = validateNumericOption(liteLLMOptions[role], name, raw)
    if (option.requestOption) request[name] = value
    else result[name] = value
  }

  if (Object.keys(request).length) result.additional_kwargs = request
  if (apiBase !== undefined) {
    const url = typeof apiBase === 'string' ? URL.parse(apiBase.trim()) : null
    if (
      !url ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'Enter an HTTP or HTTPS API base URL without credentials, a query, or a fragment.'
      )
    }
    result.api_base = apiBase
  }
  return result
}
