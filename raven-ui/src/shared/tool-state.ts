import type { RetrievalSelection } from './backend'
import type { ImportedEvidence } from './evidence'
import type { NavigationFile } from './navigation'
import type { EvidenceReference, RetrievalInput } from './retrieval'

export type SavedScope = {
  all: boolean
  query: string
  selected: [string, [string, string][] | null][]
}
export type SavedToolForm = {
  query?: string
  method?: RetrievalInput['method']
  options?: Record<string, string>
  matchCase?: boolean
  wholeWord?: boolean
  scope?: SavedScope
}
export type SavedRetrieved = {
  input?: RetrievalInput
  agreement?: string
  sections: (EvidenceReference & { sources: string[] })[]
}
export type SavedReconstructed = {
  knowledge_name: string
  file_name: string
  navigation_type: string
  sections: { section_id: string; highlighted: boolean }[]
}[]
export type SavedFind = {
  options: { query: string; matchCase: boolean; wholeWord: boolean }
  files: { knowledge: string; file: string; sections: string[] }[]
}
export type SavedLocation =
  | { kind: 'knowledges' }
  | { kind: 'files'; knowledge: string }
  | { kind: 'sections'; knowledge: string; file: NavigationFile; view: 'metadata' | 'content' }
export type ToolTabState = {
  form?: SavedToolForm
  retrieval?: SavedRetrieved
  reconstruction?: SavedReconstructed
  evidence?: ImportedEvidence
  find?: SavedFind
  navigation?: {
    entries: { location: SavedLocation; search: { query: string; field: string } }[]
    index: number
  }
}

// Workspace files contain only form values and source references, never document text.
export function validToolState(value: unknown): value is ToolTabState {
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v)
  const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 32768
  const texts = (v: unknown): boolean => Array.isArray(v) && v.every(text)
  const reference = (v: unknown): boolean =>
    object(v) && text(v.knowledge_name) && text(v.file_name) && text(v.section_id)
  const selections = (v: unknown): v is RetrievalSelection[] =>
    Array.isArray(v) &&
    v.every(
      (item) =>
        object(item) &&
        text(item.knowledge_name) &&
        (item.file_id == null || text(item.file_id)) &&
        (item.file_name == null || text(item.file_name))
    )
  if (!object(value)) return false
  try {
    if (JSON.stringify(value).length > 4_000_000) return false
    // Also reject unknown fields such as raw_content or response snapshots anywhere in the tree.
    const allowed = new Set([
      'form',
      'query',
      'method',
      'options',
      'scope',
      'all',
      'selected',
      'matchCase',
      'wholeWord',
      'retrieval',
      'input',
      'agreement',
      'sections',
      'sources',
      'knowledge_name',
      'file_name',
      'file_id',
      'section_id',
      'selections',
      'reconstruction',
      'navigation_type',
      'highlighted',
      'evidence',
      'path',
      'document',
      'find',
      'files',
      'knowledge',
      'file',
      'navigation',
      'entries',
      'location',
      'kind',
      'view',
      'search',
      'field',
      'index',
      'section_count',
      'chunk_count',
      'ingested_at',
      'top_k',
      'top_k_section',
      'top_k_sections',
      'top_k_knowledge',
      'top_k_files',
      'max_per_read',
      'anchor_count',
      'full_retrieval'
    ])
    const keysValid = (v: unknown): boolean =>
      Array.isArray(v)
        ? v.every(keysValid)
        : !object(v) ||
          Object.entries(v).every(([key, item]) => allowed.has(key) && keysValid(item))
    if (!keysValid(value)) return false
    const form = value.form
    if (form !== undefined) {
      if (
        !object(form) ||
        (form.query !== undefined && !text(form.query)) ||
        (form.method !== undefined &&
          !['embedded', 'hierarchical', 'vector-conditioned', 'agreement'].includes(
            String(form.method)
          )) ||
        (form.matchCase !== undefined && typeof form.matchCase !== 'boolean') ||
        (form.wholeWord !== undefined && typeof form.wholeWord !== 'boolean') ||
        (form.options !== undefined &&
          (!object(form.options) || !Object.values(form.options).every(text)))
      )
        return false
      const scope = form.scope
      if (
        scope !== undefined &&
        (!object(scope) ||
          typeof scope.all !== 'boolean' ||
          !text(scope.query) ||
          !Array.isArray(scope.selected) ||
          !scope.selected.every(
            (entry) =>
              Array.isArray(entry) &&
              text(entry[0]) &&
              (entry[1] === null ||
                (Array.isArray(entry[1]) &&
                  entry[1].every((pair) => Array.isArray(pair) && text(pair[0]) && text(pair[1]))))
          ))
      )
        return false
    }
    const retrieval = value.retrieval
    if (retrieval !== undefined) {
      if (
        !object(retrieval) ||
        !Array.isArray(retrieval.sections) ||
        !retrieval.sections.every(
          (item) => reference(item) && object(item) && texts(item.sources)
        ) ||
        (retrieval.agreement !== undefined && !text(retrieval.agreement))
      )
        return false
      const input = retrieval.input
      if (
        input !== undefined &&
        (!object(input) ||
          !text(input.query) ||
          !['embedded', 'hierarchical', 'vector-conditioned', 'agreement'].includes(
            String(input.method)
          ) ||
          !selections(input.selections) ||
          !object(input.options) ||
          !Object.values(input.options).every(
            (v) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
          ))
      )
        return false
    }
    if (
      value.reconstruction !== undefined &&
      (!Array.isArray(value.reconstruction) ||
        !value.reconstruction.every(
          (file) =>
            object(file) &&
            text(file.knowledge_name) &&
            text(file.file_name) &&
            text(file.navigation_type) &&
            Array.isArray(file.sections) &&
            file.sections.every(
              (section) =>
                object(section) &&
                text(section.section_id) &&
                typeof section.highlighted === 'boolean'
            )
        ))
    )
      return false
    const evidence = value.evidence
    if (
      evidence !== undefined &&
      (!object(evidence) ||
        !text(evidence.path) ||
        !object(evidence.document) ||
        !Array.isArray(evidence.document.sections) ||
        !evidence.document.sections.every(reference))
    )
      return false
    const find = value.find
    if (
      find !== undefined &&
      (!object(find) ||
        !object(find.options) ||
        !text(find.options.query) ||
        typeof find.options.matchCase !== 'boolean' ||
        typeof find.options.wholeWord !== 'boolean' ||
        !Array.isArray(find.files) ||
        !find.files.every(
          (file) => object(file) && text(file.knowledge) && text(file.file) && texts(file.sections)
        ))
    )
      return false
    const nav = value.navigation
    if (nav !== undefined) {
      if (
        !object(nav) ||
        !Array.isArray(nav.entries) ||
        !nav.entries.length ||
        nav.entries.length > 100 ||
        !Number.isInteger(nav.index) ||
        Number(nav.index) < 0 ||
        Number(nav.index) >= nav.entries.length
      )
        return false
      if (
        !nav.entries.every((entry) => {
          if (
            !object(entry) ||
            !object(entry.search) ||
            !text(entry.search.query) ||
            !text(entry.search.field) ||
            !object(entry.location)
          )
            return false
          const l = entry.location
          return (
            l.kind === 'knowledges' ||
            (text(l.knowledge) &&
              (l.kind === 'files' ||
                (l.kind === 'sections' &&
                  ['content', 'metadata'].includes(String(l.view)) &&
                  object(l.file) &&
                  text(l.file.file_id) &&
                  text(l.file.file_name) &&
                  text(l.file.navigation_type))))
          )
        })
      )
        return false
    }
    return true
  } catch {
    return false
  }
}
