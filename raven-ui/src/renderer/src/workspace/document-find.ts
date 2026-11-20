import type { KnowledgeSection, NavigationApi, NavigationFile } from '../../../shared/navigation'
import type { RetrievalSelection } from '../../../shared/backend'

export type FindOptions = { query: string; matchCase: boolean; wholeWord: boolean }
export type TextHit = {
  sectionId: string
  sectionIndex: number
  offsets: number[]
  snippet: string
}
export type FileHits = { knowledge: string; file: string; hits: TextHit[] }
export type FindProgress = { files: number; sections: number; matches: number }
export const FIND_LIMIT = 10000

export function matchSections(sections: KnowledgeSection[], options: FindOptions): TextHit[] {
  if (!options.query) return []
  const pattern = new RegExp(
    options.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    options.matchCase ? 'gu' : 'giu'
  )
  const word = /[\p{L}\p{M}\p{N}_]/u
  const hits: TextHit[] = []
  let remaining = FIND_LIMIT
  for (const section of sections) {
    const offsets: number[] = []
    const content = section.raw_content
    pattern.lastIndex = 0
    let match: RegExpExecArray | null
    while (remaining > 0 && (match = pattern.exec(content))) {
      const before =
        Array.from(content.slice(Math.max(0, match.index - 2), match.index)).at(-1) ?? ''
      const after =
        Array.from(
          content.slice(match.index + match[0].length, match.index + match[0].length + 2)
        )[0] ?? ''
      if (options.wholeWord && (word.test(before) || word.test(after))) continue
      offsets.push(match.index)
      remaining--
    }
    if (offsets.length) {
      const start = Math.max(0, offsets[0] - 70)
      hits.push({
        sectionId: section.section_id,
        sectionIndex: section.section_index,
        offsets,
        snippet: `${start ? '…' : ''}${content.slice(start, offsets[0] + options.query.length + 110).replace(/\s+/g, ' ')}${content.length > offsets[0] + options.query.length + 110 ? '…' : ''}`
      })
    }
    if (!remaining) break
  }
  return hits
}

export async function scanDocuments(
  api: NavigationApi,
  selections: RetrievalSelection[],
  signal: AbortSignal,
  match: (sections: KnowledgeSection[]) => Promise<TextHit[]>,
  onProgress: (progress: FindProgress) => void,
  onHits: (result: FileHits) => void,
  onError: (message: string) => void
): Promise<{ limited: boolean }> {
  const progress: FindProgress = { files: 0, sections: 0, matches: 0 }
  const check = (): void => signal.throwIfAborted()
  let limited = false
  const scanFile = async (knowledge: string, file: NavigationFile): Promise<void> => {
    let cursor: number | undefined
    const seen = new Set<number>()
    do {
      check()
      if (limited) return
      const page = await api.browseSections(knowledge, file.file_name, cursor)
      check()
      const hits = await match(page.items)
      check()
      if (limited) return
      const accepted: TextHit[] = []
      for (const hit of hits) {
        const offsets = hit.offsets.slice(0, FIND_LIMIT - progress.matches)
        if (offsets.length) accepted.push({ ...hit, offsets })
        progress.matches += offsets.length
      }
      if (accepted.length) onHits({ knowledge, file: file.file_name, hits: accepted })
      progress.sections += page.items.length
      limited = progress.matches >= FIND_LIMIT
      onProgress({ ...progress })
      if (page.next_cursor === null) break
      if (seen.has(page.next_cursor)) throw new Error('RAVEN returned a repeated section cursor.')
      seen.add(page.next_cursor)
      cursor = page.next_cursor
    } while (!limited)
    progress.files++
    onProgress({ ...progress })
  }
  const scanKnowledge = async (knowledge: string, scope: RetrievalSelection[]): Promise<void> => {
    let cursor: string | undefined
    const seen = new Set<string>()
    const found = new Set<RetrievalSelection>()
    const whole = scope.length === 0 || scope.some((item) => !item.file_id && !item.file_name)
    do {
      check()
      if (limited) return
      const page = await api.browseFiles(knowledge, cursor)
      check()
      const files = page.items.filter((file) => {
        const selected = scope.filter((item) =>
          item.file_id ? item.file_id === file.file_id : item.file_name === file.file_name
        )
        selected.forEach((item) => found.add(item))
        return whole || selected.length > 0
      })
      let index = 0
      await Promise.all(
        Array.from({ length: Math.min(3, files.length) }, async () => {
          while (index < files.length && !limited) {
            check()
            const file = files[index++]
            try {
              await scanFile(knowledge, file)
            } catch (error) {
              check()
              onError(`${knowledge}/${file.file_name}: ${String(error)}`)
            }
          }
        })
      )
      if (page.next_cursor === null) break
      if (seen.has(page.next_cursor)) throw new Error('RAVEN returned a repeated file cursor.')
      seen.add(page.next_cursor)
      cursor = page.next_cursor
    } while (!limited)
    if (!whole && !limited && found.size < scope.length)
      onError(`${knowledge}: some selected files are no longer available.`)
  }
  const grouped = new Map<string, RetrievalSelection[]>()
  selections.forEach((item) =>
    grouped.set(item.knowledge_name, [...(grouped.get(item.knowledge_name) ?? []), item])
  )
  if (selections.length) {
    for (const [knowledge, scope] of grouped) {
      check()
      if (limited) break
      try {
        await scanKnowledge(knowledge, scope)
      } catch (error) {
        check()
        onError(`${knowledge}: ${String(error)}`)
      }
    }
  } else {
    let cursor: string | undefined
    const seen = new Set<string>()
    do {
      check()
      const page = await api.browseKnowledges(cursor)
      check()
      for (const knowledge of page.items) {
        if (limited) break
        try {
          await scanKnowledge(knowledge.name, [])
        } catch (error) {
          check()
          onError(`${knowledge.name}: ${String(error)}`)
        }
      }
      if (page.next_cursor === null || limited) break
      if (seen.has(page.next_cursor)) throw new Error('RAVEN returned a repeated knowledge cursor.')
      seen.add(page.next_cursor)
      cursor = page.next_cursor
    } while (!limited)
  }
  check()
  return { limited }
}
