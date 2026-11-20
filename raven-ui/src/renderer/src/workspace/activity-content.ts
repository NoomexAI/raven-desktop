import type {
  ActivityRecord,
  ActivityRun,
  ActivityInput,
  ActivityKind
} from '../../../shared/activities'
import type { BackendApi } from '../../../shared/backend'
import {
  normalizeRetrievalResult,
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
  if (run.input.kind === 'reconstruction') return { files: run.files }
  return run.result === undefined
    ? {}
    : { items: Array.isArray(run.result) ? records(run.result) : [record(run.result)] }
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
        items: names.map(
          (name) =>
            current.find((item) => item.name === name) ?? { name, status: 'No longer available' }
        )
      }
      break
    }
    case 'list_files':
      content = { items: records(details.files) }
      break
    case 'list_sections': {
      const items = await readReferences(records(details.sections))
      if (!details.get_content) items.forEach((item) => delete item.raw_content)
      content = { items }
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
      content = { retrieval: normalizeRetrievalResult(items) }
      if (typeof details.agreement_type === 'string')
        content.retrieval!.agreement = details.agreement_type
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
