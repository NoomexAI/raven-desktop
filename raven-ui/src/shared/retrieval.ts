import type { QuickAccessTask, RetrievalSelection } from './backend'
import type { EvidenceDocument, ImportedEvidence } from './evidence'

export const retrievalMethods = {
  embedded: 'Embedded',
  hierarchical: 'Hierarchical',
  'vector-conditioned': 'Vector-conditioned',
  agreement: 'Agreement'
} as const
export type RetrievalMethod = keyof typeof retrievalMethods
export type EvidenceReference = { knowledge_name: string; file_name: string; section_id: string }
export type RetrievedSection = EvidenceReference & { raw_content: string; sources: string[] }
export type RetrievalResult = { sections: RetrievedSection[]; agreement?: string }
export type ReconstructedFile = {
  knowledge_name: string
  file_name: string
  navigation_type: string
  sections: {
    section_id: string
    highlighted: boolean
    raw_content: string
    source_range: number[] | null
  }[]
}
export type RetrievalInput = {
  method: RetrievalMethod
  query: string
  selections: RetrievalSelection[]
  options: Record<string, number | boolean>
}
export type RetrievalOperation = QuickAccessTask & {
  kind: 'retrieval' | 'reconstruction'
  operationId?: string
  input?: RetrievalInput
  result?: RetrievalResult
  files?: ReconstructedFile[]
}
export type RetrievalWorkspace = {
  tabId: string
  retrieval?: RetrievalOperation
  reconstruction?: RetrievalOperation
}
export const retrievalChannels = {
  start: 'retrieval:start',
  reconstruct: 'retrieval:reconstruct',
  reconstructEvidence: 'retrieval:reconstruct-evidence',
  cancel: 'retrieval:cancel',
  snapshot: 'retrieval:snapshot',
  changed: 'retrieval:changed'
} as const
export interface RetrievalApi {
  exportEvidence(document: EvidenceDocument): Promise<string | null>
  openEvidence(): Promise<ImportedEvidence | null>
  retrieve(tabId: string, input: RetrievalInput): Promise<void>
  reconstruct(tabId: string, references: EvidenceReference[]): Promise<void>
  reconstructEvidence(tabId: string, references: EvidenceReference[]): Promise<void>
  cancelRetrieval(tabId: string): Promise<void>
  getRetrievalWorkspaces(): Promise<RetrievalWorkspace[]>
  onRetrievalWorkspace(listener: (workspace: RetrievalWorkspace) => void): () => void
}

export function evidenceKey(reference: EvidenceReference): string {
  return JSON.stringify([reference.knowledge_name, reference.file_name, reference.section_id])
}

export function normalizeRetrievalResult(value: unknown): RetrievalResult {
  const sections = new Map<string, RetrievedSection>()
  function add(items: unknown, source: string): void {
    if (!Array.isArray(items)) throw new Error('RAVEN returned an invalid retrieval result.')
    for (const item of items) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof item.knowledge_name !== 'string' ||
        typeof item.file_name !== 'string' ||
        typeof item.section_id !== 'string' ||
        typeof item.raw_content !== 'string'
      ) {
        throw new Error('RAVEN returned an invalid section reference.')
      }
      const key = evidenceKey(item)
      const existing = sections.get(key)
      if (existing) {
        if (!existing.sources.includes(source)) existing.sources.push(source)
      } else
        sections.set(key, {
          knowledge_name: item.knowledge_name,
          file_name: item.file_name,
          section_id: item.section_id,
          raw_content: item.raw_content,
          sources: [source]
        })
    }
  }
  let agreement: string | undefined
  if (Array.isArray(value)) add(value, 'Retrieval')
  else if (
    value &&
    typeof value === 'object' &&
    'agreement_type' in value &&
    typeof value.agreement_type === 'string' &&
    'retrieved_content' in value
  ) {
    agreement = value.agreement_type
    const content = value.retrieved_content
    if (Array.isArray(content)) add(content, 'Embedded & hierarchical')
    else if (
      content &&
      typeof content === 'object' &&
      'embedded_retrieval' in content &&
      'hierarchical_retrieval' in content
    ) {
      add(content.embedded_retrieval, 'Embedded')
      add(content.hierarchical_retrieval, 'Hierarchical')
    } else throw new Error('RAVEN returned an invalid agreement result.')
  } else throw new Error('RAVEN returned an invalid retrieval result.')
  return { sections: [...sections.values()], agreement }
}

export function parseReconstructedFile(value: Record<string, unknown>): ReconstructedFile {
  if (
    typeof value.knowledge_name !== 'string' ||
    typeof value.file_name !== 'string' ||
    typeof value.navigation_type !== 'string' ||
    !Array.isArray(value.sections)
  ) {
    throw new Error('RAVEN returned an invalid reconstructed file.')
  }
  const sections = value.sections.map((section) => {
    if (
      !section ||
      typeof section !== 'object' ||
      typeof section.section_id !== 'string' ||
      typeof section.raw_content !== 'string' ||
      typeof section.highlighted !== 'boolean' ||
      !(
        section.source_range == null ||
        (Array.isArray(section.source_range) && section.source_range.every(Number.isSafeInteger))
      )
    ) {
      throw new Error('RAVEN returned invalid reconstructed section content.')
    }
    return {
      section_id: section.section_id,
      raw_content: section.raw_content,
      highlighted: section.highlighted,
      source_range: section.source_range ?? null
    }
  })
  return {
    knowledge_name: value.knowledge_name,
    file_name: value.file_name,
    navigation_type: value.navigation_type,
    sections
  }
}
