import type {
  KnowledgeSection,
  NavigationFile,
  NavigationKnowledge
} from '../../../shared/navigation'
import { formatResourceDate } from '../components/resourceDate'
import type { BrowseData, BrowseLocation } from './navigation-browser'

export type NavigationSearchField =
  | 'all'
  | 'name'
  | 'summary'
  | 'createdAt'
  | 'ingestedAt'
  | 'sectionCount'
  | 'sectionIndex'
  | 'sourceRange'
  | 'keywords'
  | 'conditions'
  | 'definitions'
  | 'sectionId'
  | 'sourceElementIds'
  | 'content'
export type NavigationSearch = { query: string; field: NavigationSearchField }
type SearchFields = Partial<Record<NavigationSearchField, string>>

const textIcon = 'M4 5h12M4 8.5h12M4 12h12M4 15.5h7'
const dateIcon = 'M5 5h10v11H5zM7 3v4M13 3v4M5 9h10'
const numberIcon = 'M8 3 6 17M14 3l-2 14M3 7h14M2 13h14'
const fieldOptions: Record<NavigationSearchField, { label: string; icon: string }> = {
  all: { label: 'All', icon: 'M3 5h14M5.5 10h9M8 15h4' },
  name: { label: 'Name', icon: 'M4.5 5h11M10 5v10M7.5 15h5' },
  summary: { label: 'Summary', icon: textIcon },
  createdAt: { label: 'Created At', icon: dateIcon },
  ingestedAt: { label: 'Ingested At', icon: dateIcon },
  sectionCount: { label: 'Section Count', icon: numberIcon },
  sectionIndex: { label: 'Section Number', icon: numberIcon },
  sourceRange: { label: 'Source Range', icon: 'M3 10h14M6 6l-4 4 4 4M14 6l4 4-4 4' },
  keywords: { label: 'Keywords', icon: 'M3 3h7l7 7-7 7-7-7zM6 6h.01' },
  conditions: { label: 'Conditions', icon: 'M3 10l4 4 10-10M10 16h7' },
  definitions: { label: 'Definitions', icon: 'M3 4h6l1 2 1-2h6v12h-6l-1 1-1-1H3zM10 6v11' },
  sectionId: { label: 'Section ID', icon: 'M3 4h14v12H3zM6 7h3v6H6zM12 7h2M12 10h2M12 13h2' },
  sourceElementIds: { label: 'Source Element IDs', icon: 'M7 4H4v12h3M13 4h3v12h-3M9 10h2' },
  content: { label: 'Content', icon: textIcon }
}

export function navigationSearchOptions(
  location: BrowseLocation
): { value: NavigationSearchField; label: string; icon: string }[] {
  const fields: NavigationSearchField[] =
    location.kind === 'knowledges'
      ? ['all', 'name', 'summary', 'createdAt']
      : location.kind === 'files'
        ? ['all', 'name', 'ingestedAt', 'sectionCount']
        : location.view === 'metadata'
          ? [
              'all',
              'sectionIndex',
              'summary',
              'keywords',
              'conditions',
              'definitions',
              'sectionId',
              'sourceElementIds',
              'sourceRange'
            ]
          : ['all', 'content', 'sectionIndex', 'sourceRange']
  return fields.map((value) => ({ value, ...fieldOptions[value] }))
}

export function navigationSearchTerms(query: string): string[] {
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
}

function matches(fields: SearchFields, search: NavigationSearch): boolean {
  const text = (
    search.field === 'all' ? Object.values(fields).join(' ') : (fields[search.field] ?? '')
  ).toLocaleLowerCase()
  return navigationSearchTerms(search.query).every((term) => text.includes(term))
}
function dateText(iso: string): string {
  return `${formatResourceDate(iso)} ${iso}`
}
function knowledgeFields(item: NavigationKnowledge): SearchFields {
  return { name: item.name, summary: item.user_summary, createdAt: dateText(item.created_at) }
}
function fileFields(item: NavigationFile): SearchFields {
  return {
    name: item.file_name,
    ingestedAt: dateText(item.ingested_at),
    sectionCount: String(item.section_count)
  }
}
function sectionFields(section: KnowledgeSection, view: 'metadata' | 'content'): SearchFields {
  const common = {
    sectionIndex: `Section ${section.section_index}`,
    sourceRange: section.source_range
      ? [
          section.source_range.join('–'),
          section.source_range.join('-'),
          section.source_range.join(' ')
        ].join(' ')
      : ''
  }
  return view === 'content'
    ? { ...common, content: section.raw_content }
    : {
        ...common,
        summary: section.summary,
        keywords: section.keywords.join(' '),
        conditions: section.conditions.join(' '),
        definitions: section.definitions.join(' '),
        sectionId: section.section_id,
        sourceElementIds: section.source_element_ids.join(' ')
      }
}

export function filterBrowseData(
  data: BrowseData,
  location: BrowseLocation,
  search: NavigationSearch
): BrowseData {
  if (!search.query.trim()) return data
  if (data.kind === 'knowledges')
    return {
      ...data,
      page: {
        ...data.page,
        items: data.page.items.filter((item) => matches(knowledgeFields(item), search))
      }
    }
  if (data.kind === 'files')
    return {
      ...data,
      page: {
        ...data.page,
        items: data.page.items.filter((item) => matches(fileFields(item), search))
      }
    }
  const view = location.kind === 'sections' ? location.view : 'metadata'
  return {
    ...data,
    page: {
      ...data.page,
      items: data.page.items.filter((item) => matches(sectionFields(item, view), search))
    }
  }
}
