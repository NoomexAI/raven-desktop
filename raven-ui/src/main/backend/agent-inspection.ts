import type { AgentTurn } from '../../shared/agent'
import { buildAgentChain, type AgentChain, type AgentTurnMessage } from '../../shared/agent-chain'
import type { EvidenceReference } from '../../shared/retrieval'
import type { KnowledgeFile } from '../../shared/backend'
import type { KnowledgeSection, NavigationPage } from '../../shared/navigation'

type Request = <T>(path: string) => Promise<T>
export function createAgentInspection(request: Request): {
  chain: (conversationId: string, turnId: string) => Promise<AgentChain>
  sourceReferences: (
    conversationId: string,
    turnId: string,
    key: string
  ) => Promise<EvidenceReference[]>
} {
  async function chain(conversationId: string, turnId: string): Promise<AgentChain> {
    const path = `/conversations/${encodeURIComponent(conversationId)}/turns/${encodeURIComponent(turnId)}`
    const turn = await request<AgentTurn>(path)
    if (!turn.result) throw new Error('This agent turn has no committed result yet.')
    const messages: AgentTurnMessage[] = []
    let cursor = 0
    for (;;) {
      const page = await request<{ items: AgentTurnMessage[]; next_cursor: number | null }>(
        `${path}/messages?order=asc&after_message_id=${cursor}`
      )
      messages.push(...page.items)
      if (page.next_cursor === null) break
      if (!Number.isSafeInteger(page.next_cursor) || page.next_cursor <= cursor)
        throw new Error('Invalid agent transcript cursor.')
      cursor = page.next_cursor
    }
    return buildAgentChain(turn, messages)
  }
  return {
    chain,
    async sourceReferences(conversationId, turnId, key) {
      const recorded = await chain(conversationId, turnId)
      const source = recorded.sources.find((source) => source.key === key)
      if (!source) throw new Error('Choose a file from this agent turn.')
      const base = `/knowledges/${encodeURIComponent(source.knowledge_name)}/files`
      let file: KnowledgeFile | undefined
      let after: string | null = null
      const seenCursors = new Set<string>()
      for (;;) {
        const page: NavigationPage<KnowledgeFile> = await request(
          `${base}?order=asc${after ? `&after_file_id=${encodeURIComponent(after)}` : ''}`
        )
        file = page.items.find((file) => file.file_name === source.file_name)
        if (file || page.next_cursor === null) break
        if (!page.next_cursor || seenCursors.has(page.next_cursor))
          throw new Error('Invalid file cursor.')
        seenCursors.add(page.next_cursor)
        after = page.next_cursor
      }
      if (!file || (source.file_id && source.file_id !== file.file_id))
        throw new Error('The original file is no longer available in the library.')
      const sections: KnowledgeSection[] = []
      // The library navigation route takes a filename. Conversation activity routes take a file ID.
      const sectionsPath = `${base}/${encodeURIComponent(file.file_name)}/sections`
      let cursor = 0
      for (;;) {
        const page = await request<NavigationPage<KnowledgeSection, number>>(
          `${sectionsPath}?order=asc&after_section_index=${cursor}`
        )
        sections.push(...page.items)
        if (page.next_cursor === null) break
        if (!Number.isSafeInteger(page.next_cursor) || page.next_cursor <= cursor)
          throw new Error('Invalid section cursor.')
        cursor = page.next_cursor
      }
      const available = new Set(sections.map((section) => section.section_id))
      if (source.section_ids.some((id) => !available.has(id)))
        throw new Error(
          'Sections recorded in this turn are no longer available in the original file.'
        )
      const ids = source.read_whole_file
        ? [...available]
        : source.highlighted_ids.length
          ? source.highlighted_ids
          : sections.slice(0, 1).map((s) => s.section_id)
      if (!ids.length) throw new Error('This file has no stored sections to reconstruct.')
      return ids.map((section_id) => ({
        knowledge_name: source.knowledge_name,
        file_name: source.file_name,
        section_id
      }))
    }
  }
}
