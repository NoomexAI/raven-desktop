import type { NavigationApi, KnowledgeSection } from '../../../shared/navigation'
import type { RetrievalResult, ReconstructedFile } from '../../../shared/retrieval'
import type { ToolTabState } from '../../../shared/tool-state'
import { matchSections, type FileHits } from './document-find'

export async function restoreToolResults(
  api: NavigationApi,
  saved: ToolTabState,
  signal: AbortSignal
): Promise<{
  retrieval?: RetrievalResult
  files?: ReconstructedFile[]
  find?: FileHits[]
  warnings: string[]
}> {
  const warnings: string[] = []
  const cache = new Map<string, Promise<KnowledgeSection | undefined>>()
  const read = (
    knowledge: string,
    file: string,
    section: string
  ): Promise<KnowledgeSection | undefined> => {
    signal.throwIfAborted()
    const key = JSON.stringify([knowledge, file, section])
    if (!cache.has(key))
      cache.set(
        key,
        api.readSection(knowledge, file, section).catch((error) => {
          warnings.push(`${knowledge}/${file}/${section} is unavailable: ${String(error)}`)
          return undefined
        })
      )
    return cache.get(key)!
  }
  async function batches<T, R>(items: T[], load: (item: T) => Promise<R>): Promise<R[]> {
    const result: R[] = []
    for (let i = 0; i < items.length; i += 8) {
      signal.throwIfAborted()
      result.push(...(await Promise.all(items.slice(i, i + 8).map(load))))
    }
    signal.throwIfAborted()
    return result
  }
  const retrieval = saved.retrieval
    ? {
        agreement: saved.retrieval.agreement,
        sections: (
          await batches(saved.retrieval.sections, async (ref) => {
            const section = await read(ref.knowledge_name, ref.file_name, ref.section_id)
            return section ? { ...ref, raw_content: section.raw_content } : undefined
          })
        ).filter((section) => section !== undefined)
      }
    : undefined
  const files: ReconstructedFile[] | undefined = saved.reconstruction ? [] : undefined
  for (const ref of saved.reconstruction ?? []) {
    signal.throwIfAborted()
    try {
      const current = new Map<string, KnowledgeSection>()
      let cursor: number | undefined
      const seen = new Set<number>()
      do {
        const page = await api.browseSections(ref.knowledge_name, ref.file_name, cursor)
        signal.throwIfAborted()
        page.items.forEach((section) => current.set(section.section_id, section))
        if (page.next_cursor === null) break
        if (seen.has(page.next_cursor)) throw new Error('Repeated section cursor.')
        seen.add(page.next_cursor)
        cursor = page.next_cursor
      } while (!signal.aborted)
      const sections = ref.sections.flatMap((section) => {
        const stored = current.get(section.section_id)
        if (!stored) {
          warnings.push(
            `${ref.knowledge_name}/${ref.file_name}/${section.section_id} is unavailable.`
          )
          return []
        }
        return [{ ...section, raw_content: stored.raw_content, source_range: stored.source_range }]
      })
      files!.push({ ...ref, sections })
    } catch (error) {
      signal.throwIfAborted()
      warnings.push(`${ref.knowledge_name}/${ref.file_name} is unavailable: ${String(error)}`)
    }
  }
  const find: FileHits[] | undefined = saved.find ? [] : undefined
  for (const file of saved.find?.files ?? []) {
    const sections = await batches(file.sections, (id) => read(file.knowledge, file.file, id))
    const hits = matchSections(
      sections.filter((section) => section !== undefined),
      saved.find!.options
    )
    if (!hits.length && sections.some((section) => section !== undefined))
      warnings.push(
        `Saved matches in ${file.knowledge}/${file.file} no longer match the saved search text.`
      )
    if (hits.length) find!.push({ knowledge: file.knowledge, file: file.file, hits })
  }
  signal.throwIfAborted()
  return { retrieval, files, find, warnings }
}
