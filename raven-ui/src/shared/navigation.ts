import type { Knowledge, KnowledgeFile } from './backend'

export type NavigationPage<T, Cursor = string> = { items: T[]; next_cursor: Cursor | null }
export type NavigationKnowledge = Knowledge & { count: number }
export type NavigationFile = KnowledgeFile & {
  section_count: number
  chunk_count: number
  ingested_at: string
  navigation_type: string
}
export type KnowledgeSection = {
  section_id: string
  file_id: string
  file_name: string
  section_index: number
  summary: string
  keywords: string[]
  conditions: string[]
  definitions: string[]
  raw_content: string
  source_element_ids: string[]
  source_range: number[] | null
}
export type KnowledgeStats = { file_count: number; vector_count: number }

export const navigationChannels = {
  knowledges: 'navigation:knowledges',
  files: 'navigation:files',
  sections: 'navigation:sections',
  section: 'navigation:section',
  stats: 'navigation:stats'
} as const

export interface NavigationApi {
  browseKnowledges(after?: string): Promise<NavigationPage<NavigationKnowledge>>
  browseFiles(knowledge: string, after?: string): Promise<NavigationPage<NavigationFile>>
  browseSections(
    knowledge: string,
    file: string,
    after?: number
  ): Promise<NavigationPage<KnowledgeSection, number>>
  readSection(knowledge: string, file: string, sectionId: string): Promise<KnowledgeSection>
  getKnowledgeStats(knowledge: string): Promise<KnowledgeStats>
}
