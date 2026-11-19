import type {
  KnowledgeSection,
  KnowledgeStats,
  NavigationApi,
  NavigationFile,
  NavigationKnowledge,
  NavigationPage
} from '../../../shared/navigation'
import type { NavigationHistory } from './navigation-history'
import type { NavigationSearch } from './navigation-search'

export type BrowseLocation =
  | { kind: 'knowledges' }
  | { kind: 'files'; knowledge: string }
  | { kind: 'sections'; knowledge: string; file: NavigationFile; view: 'metadata' | 'content' }

export type BrowseData =
  | { kind: 'knowledges'; page: NavigationPage<NavigationKnowledge> }
  | { kind: 'files'; page: NavigationPage<NavigationFile>; stats: KnowledgeStats }
  | { kind: 'sections'; page: NavigationPage<KnowledgeSection, number> }

export type BrowseSnapshot = {
  location: BrowseLocation
  data?: BrowseData
  expandedFiles: string[]
  error: string
  search: NavigationSearch
}

export function browseLocationKey(location: BrowseLocation, includeView = true): string {
  return JSON.stringify(
    location.kind === 'knowledges'
      ? ['knowledges']
      : location.kind === 'files'
        ? ['files', location.knowledge]
        : [
            'sections',
            location.knowledge,
            location.file.file_id,
            location.file.file_name,
            includeView ? location.view : ''
          ]
  )
}

export function browseSnapshot(
  history: NavigationHistory<BrowseSnapshot>,
  location: BrowseLocation
): BrowseSnapshot {
  const cached = [...history.entries]
    .reverse()
    .find((entry) => browseLocationKey(entry.location) === browseLocationKey(location))
  const sectionCache =
    location.kind === 'sections'
      ? [...history.entries]
          .reverse()
          .find(
            (entry) =>
              entry.data?.kind === 'sections' &&
              browseLocationKey(entry.location, false) === browseLocationKey(location, false)
          )
      : undefined
  const active = history.entries[history.index]
  const activeSections =
    active.data?.kind === 'sections' &&
    browseLocationKey(active.location, false) === browseLocationKey(location, false)
      ? active.data
      : undefined
  return {
    location,
    data: activeSections ?? cached?.data ?? sectionCache?.data,
    expandedFiles: cached?.expandedFiles ?? [],
    search: cached?.search ?? { query: '', field: 'all' },
    error: ''
  }
}

export async function loadBrowseData(
  api: NavigationApi,
  location: BrowseLocation,
  previous?: BrowseData
): Promise<BrowseData> {
  if (location.kind === 'knowledges') {
    const old = previous?.kind === location.kind ? previous.page : undefined
    const page = await api.browseKnowledges(old?.next_cursor ?? undefined)
    return { kind: location.kind, page: { ...page, items: [...(old?.items ?? []), ...page.items] } }
  }
  if (location.kind === 'files') {
    const old = previous?.kind === location.kind ? previous : undefined
    const [page, stats] = await Promise.all([
      api.browseFiles(location.knowledge, old?.page.next_cursor ?? undefined),
      old ? Promise.resolve(old.stats) : api.getKnowledgeStats(location.knowledge)
    ])
    return {
      kind: location.kind,
      stats,
      page: { ...page, items: [...(old?.page.items ?? []), ...page.items] }
    }
  }
  const old = previous?.kind === location.kind ? previous.page : undefined
  const page = await api.browseSections(
    location.knowledge,
    location.file.file_name,
    old?.next_cursor ?? undefined
  )
  return { kind: location.kind, page: { ...page, items: [...(old?.items ?? []), ...page.items] } }
}
