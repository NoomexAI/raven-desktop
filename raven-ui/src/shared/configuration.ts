export type ConfigurationValues = Record<string, number | boolean | string | string[]>
export const desktopUserId = '00000000-0000-0000-0000-000000000001'
export type SystemSettingsSnapshot = {
  saved: ConfigurationValues
  active: ConfigurationValues
  revision: string
  restart_required: boolean
}
export type RuntimeSettings = ConfigurationValues & { revision: number }

export const runtimeGroups = {
  Ingestion: [
    'breakpoint_percentile_threshold',
    'buffer_size',
    'max_extraction_retries',
    'chunk_size',
    'chunk_overlap'
  ],
  Retrieval: [
    'retrieval_top_k',
    'retrieval_top_k_knowledge',
    'retrieval_top_k_files',
    'full_retrieval',
    'retrieval_max_per_read',
    'retrieval_anchor_count'
  ],
  'Agent & memory': ['agent_max_iterations', 'memory_token_limit', 'memory_top_k']
}

export const systemGroups = {
  'Operations & concurrency': ['max_active_operations_per_user', 'max_active_operations'],
  Uploads: ['max_source_file_bytes', 'max_upload_request_overhead_bytes', 'max_request_body_bytes'],
  'Documents & retrieval': ['max_document_pages', 'max_retrieval_top_k', 'max_agent_iterations'],
  Resources: ['open_knowledge_limit', 'open_conversation_limit'],
  Logging: ['log_level']
}

export const configurationDescriptions: Record<string, string> = {
  breakpoint_percentile_threshold:
    'Percentile used to detect semantic boundaries when splitting documents. Higher values generally produce fewer splits. Range: 1–100.',
  buffer_size:
    'Number of neighboring sentences on each side included when comparing semantic similarity. Must be at least 1.',
  max_extraction_retries: 'Maximum retry count for document extraction. Must be at least 1.',
  chunk_size: 'Target token size for text chunks. Must be greater than the chunk overlap.',
  chunk_overlap:
    'Number of tokens shared between adjacent chunks. Can be 0; must be smaller than the chunk size.',
  retrieval_top_k:
    'Default number of results for general retrieval. Limited by the active system retrieval maximum.',
  retrieval_top_k_knowledge:
    'Default number of knowledge-level retrieval results. Limited by the active system retrieval maximum.',
  retrieval_top_k_files:
    'Default number of file-level retrieval results. Limited by the active system retrieval maximum.',
  full_retrieval: 'Use full retrieval by default rather than the lighter retrieval mode.',
  retrieval_max_per_read:
    'Maximum amount of retrieved content returned in each read. Must be at least 1.',
  retrieval_anchor_count:
    'Number of document navigation anchors included with retrieval results. Use 0 to omit anchors.',
  agent_max_iterations:
    'Maximum iterations allowed for an agent run by default. Limited by the active system agent maximum.',
  memory_token_limit: 'Token budget for conversation memory. Must be at least 1.',
  memory_top_k: 'Number of relevant memory items retrieved for a conversation. Must be at least 1.',
  max_active_operations_per_user:
    'Maximum simultaneous operations for one user. Cannot exceed the global operation limit.',
  max_active_operations:
    'Maximum simultaneous operations across the server. Must be at least the per-user limit.',
  max_source_file_bytes: 'Maximum size of a single source document, in bytes. Must be at least 1.',
  max_upload_request_overhead_bytes:
    'Additional bytes allowed around an uploaded file for multipart boundaries and metadata. Must be at least 1.',
  max_request_body_bytes:
    'Maximum body size for ordinary non-upload HTTP requests, in bytes. File uploads use the source file limit plus upload overhead instead.',
  max_document_pages: 'Maximum permitted page count for a document. Must be at least 1.',
  max_retrieval_top_k:
    'System ceiling for runtime retrieval result counts. Existing runtime settings must fit within this limit.',
  max_agent_iterations:
    'System ceiling for runtime agent iterations. Existing runtime settings must fit within this limit.',
  open_knowledge_limit:
    'Maximum number of knowledge resources kept open in a user runtime. Must be at least 1.',
  open_conversation_limit:
    'Maximum number of conversation resources kept open in a user runtime. Must be at least 1.',
  log_level:
    'Minimum severity written to backend logs in .raven/logs/. None disables logging. Debug is most detailed; critical records only the most severe failures. Logs may contain sensitive information, including API keys. Double-check logs before sharing them. Requires a restart.'
}

export function configurationBounds(
  name: string,
  values: ConfigurationValues,
  activeSystem?: ConfigurationValues
): { min: number; max: number; step: number } {
  const min = ['chunk_overlap', 'retrieval_anchor_count'].includes(name) ? 0 : 1
  let max = Number.MAX_SAFE_INTEGER
  if (name === 'breakpoint_percentile_threshold') max = 100
  if (name === 'chunk_overlap') max = Number(values.chunk_size) - 1
  if (name === 'max_active_operations_per_user') max = Number(values.max_active_operations)
  if (name.startsWith('retrieval_top_k') && activeSystem)
    max = Number(activeSystem.max_retrieval_top_k)
  if (name === 'agent_max_iterations' && activeSystem)
    max = Number(activeSystem.max_agent_iterations)
  return { min, max, step: 1 }
}

export function validateConfiguration(
  values: ConfigurationValues,
  groups: Record<string, string[]>,
  activeSystem?: ConfigurationValues
): string | undefined {
  for (const name of Object.values(groups).flat()) {
    const value = values[name]
    if (typeof value !== 'number') continue
    const { min, max } = configurationBounds(name, values, activeSystem)
    if (value > max && Number.isSafeInteger(value)) {
      const systemLimit = name.startsWith('retrieval_top_k')
        ? 'max_retrieval_top_k'
        : name === 'agent_max_iterations'
          ? 'max_agent_iterations'
          : undefined
      if (systemLimit && activeSystem) {
        return `${configurationLabel(name)} cannot exceed ${configurationLabel(systemLimit)} (${systemLimit}) in System settings. Its currently active value is ${max}.`
      }
      if (name === 'chunk_overlap') {
        return `Chunk overlap must be smaller than Chunk size (chunk_size), currently ${values.chunk_size}.`
      }
      if (name === 'max_active_operations_per_user') {
        return `Max active operations per user cannot exceed Max active operations (max_active_operations) in System settings, currently ${max}.`
      }
    }
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      return `${configurationLabel(name)} must be a whole number between ${min} and ${max}.`
    }
  }
  return undefined
}

export function configurationLabel(name: string): string {
  return name.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase())
}
