type NumericOption = {
  name: string
  label: string
  min: number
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

export function toLiteLLMOptions(
  role: keyof typeof liteLLMOptions,
  options: unknown,
  apiBase: unknown
): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  const request: Record<string, number> = {}

  if (options !== undefined) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new Error('Check the advanced options for each model.')
    }
    for (const [name, value] of Object.entries(options)) {
      const option = liteLLMOptions[role].find((entry) => entry.name === name)
      if (
        !option ||
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < option.min ||
        (option.max !== undefined && value > option.max) ||
        (option.step === 1 && !Number.isSafeInteger(value))
      ) {
        throw new Error(`Check the value for ${option?.label ?? 'the advanced option'}.`)
      }
      if (option.requestOption) request[name] = value
      else result[name] = value
    }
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
