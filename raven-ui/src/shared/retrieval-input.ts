import { retrievalMethods, type EvidenceReference, type RetrievalInput } from './retrieval'

export const retrievalOptionNames = {
  embedded: ['top_k'],
  hierarchical: [
    'top_k_section',
    'top_k_knowledge',
    'full_retrieval',
    'max_per_read',
    'anchor_count'
  ],
  'vector-conditioned': ['top_k_files', 'top_k_sections', 'max_per_read', 'anchor_count'],
  agreement: ['top_k', 'top_k_knowledge', 'full_retrieval', 'max_per_read', 'anchor_count']
} as const

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid retrieval input.')
  return value as Record<string, unknown>
}
function text(value: unknown): string {
  if (typeof value !== 'string' || !value.trim())
    throw new Error('Enter valid source names and identifiers.')
  return value.trim()
}
export function validateRetrievalInput(value: unknown): RetrievalInput {
  const input = object(value)
  if (typeof input.method !== 'string' || !Object.hasOwn(retrievalMethods, input.method))
    throw new Error('Choose a retrieval method.')
  const method = input.method as RetrievalInput['method']
  const query = text(input.query)
  if (query.length > 32768) throw new Error('The query cannot exceed 32,768 characters.')
  if (!Array.isArray(input.selections)) throw new Error('Choose a valid retrieval scope.')
  const selections = input.selections.map((value) => {
    const selection = object(value)
    return {
      knowledge_name: text(selection.knowledge_name),
      ...(selection.file_id != null ? { file_id: text(selection.file_id) } : {}),
      ...(selection.file_name != null ? { file_name: text(selection.file_name) } : {})
    }
  })
  const options: RetrievalInput['options'] = {}
  for (const [name, value] of Object.entries(object(input.options))) {
    if (!(retrievalOptionNames[method] as readonly string[]).includes(name))
      throw new Error(`Unsupported retrieval option: ${name}.`)
    if (name === 'full_retrieval') {
      if (typeof value !== 'boolean') throw new Error('Full retrieval must be on or off.')
    } else if (
      typeof value !== 'number' ||
      !Number.isSafeInteger(value) ||
      value < (name === 'anchor_count' ? 0 : 1)
    ) {
      throw new Error(
        `${name} must be a whole number ${name === 'anchor_count' ? 'at least 0' : 'greater than 0'}.`
      )
    }
    options[name] = value as number | boolean
  }
  return { method, query, selections, options }
}
export function validateEvidence(value: unknown): EvidenceReference[] {
  if (!Array.isArray(value) || !value.length)
    throw new Error('Select at least one retrieved section.')
  return value.map((item) => {
    const reference = object(item)
    return {
      knowledge_name: text(reference.knowledge_name),
      file_name: text(reference.file_name),
      section_id: text(reference.section_id)
    }
  })
}
