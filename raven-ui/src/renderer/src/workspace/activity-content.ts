import type {
  ActivityRecord,
  ActivityRun,
  ActivityInput,
  ActivityKind
} from '../../../shared/activities'
import type { BackendApi } from '../../../shared/backend'
import type { NavigationFile } from '../../../shared/navigation'
import {
  normalizeRetrievalResult,
  parseReconstructedFile,
  type ReconstructedFile,
  type RetrievalResult
} from '../../../shared/retrieval'

export type ActivityContent = {
  items?: Record<string, unknown>[]
  retrieval?: RetrievalResult
  files?: ReconstructedFile[]
  warnings?: string[]
}
export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
export function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : []
}
// Both live responses and rehydrated HTTP records use the same fields and ordering.
function displayItems(
  kind: ActivityKind,
  items: Record<string, unknown>[],
  getContent = true
): Record<string, unknown>[] {
  return items.map((item) => {
    const keys =
      kind === 'list_knowledges'
        ? ['name', 'user_summary', 'count', 'created_at', 'status']
        : kind === 'list_files'
          ? [
              'file_id',
              'file_name',
              'section_count',
              'chunk_count',
              'ingested_at',
              'navigation_type',
              'status'
            ]
          : [
              'file_id',
              'file_name',
              'section_index',
              'summary',
              'keywords',
              'conditions',
              'definitions',
              ...(getContent ? ['raw_content'] : []),
              'source_element_ids',
              'source_range',
              'section_id',
              'status'
            ]
    const source =
      kind === 'list_knowledges' ? { ...item, name: item.safe_name ?? item.name } : item
    return Object.fromEntries(
      keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]])
    )
  })
}
export function activityInputFromRecord(activity: ActivityRecord): ActivityInput {
  const details = activity.details
  const file = record(details.file)
  const fields: Record<string, unknown> =
    activity.kind === 'list_files'
      ? { knowledge_name: details.knowledge_name }
      : activity.kind === 'list_sections'
        ? {
            knowledge_name: file.knowledge_name,
            file_id: file.file_id,
            limit: details.limit,
            after_section_index: details.after_section_index,
            get_content: details.get_content
          }
        : activity.kind === 'retrieval'
          ? { query: details.query, retrieval_mode: details.strategy }
          : activity.kind === 'reconstruction'
            ? { sections: details.inputs }
            : {}
  return { kind: activity.kind, fields }
}
export function liveActivityContent(run: ActivityRun): ActivityContent {
  if (run.input.kind === 'retrieval')
    return run.result === undefined ? {} : { retrieval: normalizeRetrievalResult(run.result) }
  if (run.input.kind === 'reconstruction')
    return {
      files: run.result === undefined ? run.files : records(run.result).map(parseReconstructedFile)
    }
  return run.result === undefined
    ? {}
    : {
        items: displayItems(
          run.input.kind,
          Array.isArray(run.result) ? records(run.result) : [record(run.result)],
          run.input.fields.get_content === true
        )
      }
}

// Rehydrate saved references with read-only navigation. Never re-execute a recorded action.
export async function restoreActivityContent(
  api: BackendApi,
  activity: ActivityRecord,
  signal: AbortSignal
): Promise<ActivityContent> {
  const warnings: string[] = []
  const details = activity.details
  const check = (): void => signal.throwIfAborted()
  const fileLists = new Map<string, Promise<NavigationFile[]>>()
  function filesFor(knowledge: string): Promise<NavigationFile[]> {
    let pending = fileLists.get(knowledge)
    if (!pending) {
      pending = (async () => {
        const files: NavigationFile[] = []
        let cursor: string | undefined
        const seen = new Set<string>()
        do {
          check()
          const page = await api.browseFiles(knowledge, cursor)
          check()
          files.push(...page.items)
          if (page.next_cursor === null) break
          if (seen.has(page.next_cursor)) throw new Error('RAVEN returned a repeated file cursor.')
          seen.add(page.next_cursor)
          cursor = page.next_cursor
        } while (!signal.aborted)
        return files
      })()
      fileLists.set(knowledge, pending)
    }
    return pending
  }
  async function findFile(ref: Record<string, unknown>): Promise<NavigationFile> {
    const files = await filesFor(String(ref.knowledge_name))
    const file = files.find((file) =>
      typeof ref.file_id === 'string'
        ? file.file_id === ref.file_id
        : file.file_name === ref.file_name
    )
    if (!file) throw new Error('The recorded file is no longer available.')
    return file
  }
  async function readReferences(
    refs: Record<string, unknown>[]
  ): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = []
    for (let index = 0; index < refs.length; index += 4) {
      check()
      const batch = await Promise.all(
        refs.slice(index, index + 4).map(async (ref) => {
          try {
            const section = await api.readSection(
              String(ref.knowledge_name),
              String(ref.file_name),
              String(ref.section_id)
            )
            return { ...section, knowledge_name: ref.knowledge_name }
          } catch (error) {
            warnings.push(
              `${ref.knowledge_name}/${ref.file_name}/${ref.section_id}: ${String(error)}`
            )
            return undefined
          }
        })
      )
      check()
      for (const item of batch) if (item) items.push(item)
    }
    return items
  }
  let content: ActivityContent
  switch (activity.kind) {
    case 'list_knowledges': {
      const current = await api.listKnowledges()
      check()
      const names = Array.isArray(details.knowledges) ? details.knowledges.map(String) : []
      content = {
        items: displayItems(
          activity.kind,
          names.map(
            (name) =>
              current.find((item) => item.name === name) ?? { name, status: 'No longer available' }
          )
        )
      }
      break
    }
    case 'list_files': {
      const items: Record<string, unknown>[] = []
      for (const ref of records(details.files)) {
        check()
        try {
          items.push({ ...(await findFile({ ...ref, knowledge_name: details.knowledge_name })) })
        } catch (error) {
          check()
          warnings.push(`${details.knowledge_name}/${ref.file_name}: ${String(error)}`)
          items.push({
            file_id: ref.file_id,
            file_name: ref.file_name,
            status: 'No longer available'
          })
        }
      }
      content = { items: displayItems(activity.kind, items) }
      break
    }
    case 'list_sections': {
      const items = await readReferences(records(details.sections))
      content = { items: displayItems(activity.kind, items, details.get_content === true) }
      break
    }
    case 'retrieval': {
      const sources = Array.isArray(details.sources)
        ? details.sources
        : Object.values(record(details.sources)).flatMap((value) =>
            Array.isArray(value) ? value : []
          )
      const refs = records(sources)
      const unique = [
        ...new Map(
          refs.map((ref) => [
            JSON.stringify([ref.knowledge_name, ref.file_name, ref.section_id]),
            ref
          ])
        ).values()
      ]
      const items = await readReferences(unique)
      const key = (ref: Record<string, unknown>): string =>
        JSON.stringify([ref.knowledge_name, ref.file_name, ref.section_id])
      const byReference = new Map(items.map((item) => [key(item), item]))
      const hydrate = (refs: unknown): Record<string, unknown>[] =>
        records(refs).flatMap((ref) => {
          const item = byReference.get(key(ref))
          return item ? [item] : []
        })
      content = {
        retrieval: normalizeRetrievalResult(
          typeof details.agreement_type === 'string'
            ? {
                agreement_type: details.agreement_type,
                retrieved_content: Array.isArray(details.sources)
                  ? items
                  : Object.fromEntries(
                      Object.entries(record(details.sources)).map(([branch, refs]) => [
                        branch,
                        hydrate(refs)
                      ])
                    )
              }
            : items
        )
      }
      break
    }
    case 'reconstruction': {
      const selected = new Set(
        records(details.inputs).map((ref) =>
          JSON.stringify([ref.knowledge_name, ref.file_name, ref.section_id])
        )
      )
      const files: ReconstructedFile[] = []
      for (const ref of records(details.files)) {
        check()
        const file: ReconstructedFile = {
          knowledge_name: String(ref.knowledge_name),
          file_name: String(ref.file_name),
          navigation_type: 'none',
          sections: []
        }
        try {
          const metadata = await findFile(ref)
          file.navigation_type = metadata.navigation_type
          let cursor: number | undefined
          const seen = new Set<number>()
          do {
            const page = await api.browseSections(file.knowledge_name, file.file_name, cursor)
            check()
            file.sections.push(
              ...page.items.map((section) => ({
                section_id: section.section_id,
                raw_content: section.raw_content,
                source_range: section.source_range,
                highlighted: selected.has(
                  JSON.stringify([file.knowledge_name, file.file_name, section.section_id])
                )
              }))
            )
            if (page.next_cursor === null) break
            if (seen.has(page.next_cursor))
              throw new Error('RAVEN returned a repeated section cursor.')
            seen.add(page.next_cursor)
            cursor = page.next_cursor
          } while (!signal.aborted)
          files.push(file)
        } catch (error) {
          check()
          warnings.push(`${file.knowledge_name}/${file.file_name}: ${String(error)}`)
        }
      }
      content = { files }
      break
    }
    default:
      throw new Error(`Unsupported activity: ${activity.kind satisfies never}`)
  }
  check()
  return { ...content, warnings }
}

export function activitySummary(kind: ActivityKind, fields: Record<string, unknown>): string {
  if (kind === 'list_knowledges') return 'Knowledge base'
  if (kind === 'retrieval') return String(fields.query ?? '')
  if (kind === 'reconstruction') return `${records(fields.sections).length} evidence references`
  return [fields.knowledge_name, fields.file_id ?? fields.section_id].filter(Boolean).join(' / ')
}

export function activityResultTitle(
  input: ActivityInput,
  activity?: ActivityRecord,
  result?: unknown
): string {
  const fields = input.fields
  switch (input.kind) {
    case 'list_knowledges':
      return 'Listed knowledges from the library'
    case 'list_files':
      return `Listed files from ${fields.knowledge_name}`
    case 'list_sections': {
      const file = record(activity?.details.file)
      const name = file.file_name ?? records(result)[0]?.file_name ?? fields.file_id
      return `Listed sections from ${fields.knowledge_name} / ${name}`
    }
    case 'retrieval':
      return `Retrieved sections for “${fields.query}”`
    case 'reconstruction': {
      const files = [
        ...new Set(
          records(fields.sections).map((ref) => `${ref.knowledge_name} / ${ref.file_name}`)
        )
      ]
      return files.length
        ? `Reconstructed ${files.slice(0, 2).join(', ')}${files.length > 2 ? ` and ${files.length - 2} more files` : ''}`
        : 'Reconstructed source files'
    }
  }
}
