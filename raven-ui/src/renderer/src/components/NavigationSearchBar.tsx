import type { BrowseLocation } from '../workspace/navigation-browser'
import {
  navigationSearchOptions,
  navigationSearchTerms,
  type NavigationSearch,
  type NavigationSearchField
} from '../workspace/navigation-search'
import { FieldFilterMenu } from './SearchFieldFilter'
import { SearchHighlight } from './SearchHighlight'

export function NavigationSearchBar({
  location,
  search,
  onChange
}: {
  location: BrowseLocation
  search: NavigationSearch
  onChange: (search: NavigationSearch) => void
}): React.JSX.Element {
  const label =
    location.kind === 'knowledges'
      ? 'knowledges'
      : location.kind === 'files'
        ? 'files'
        : location.view === 'metadata'
          ? 'section metadata'
          : 'section content'
  const options = navigationSearchOptions(location)
  return (
    <div
      className="navigation-tool__search search-field"
      role="search"
      aria-label={`Search ${label}`}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        <circle cx="8.5" cy="8.5" r="5" />
        <path d="m12 12 4.5 4.5" />
      </svg>
      <input
        type="search"
        data-find-field
        aria-label={`Search ${label}`}
        placeholder={
          search.field === 'all'
            ? `Search ${label}…`
            : `Search ${options.find((option) => option.value === search.field)?.label.toLowerCase()}…`
        }
        value={search.query}
        onChange={(event) => onChange({ ...search, query: event.currentTarget.value })}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            onChange({ ...search, query: '' })
          }
        }}
      />
      <FieldFilterMenu
        value={search.field}
        options={options}
        onChange={(field) => onChange({ ...search, field })}
      />
    </div>
  )
}

export function NavigationMatch({
  text,
  field,
  search
}: {
  text: string
  field: NavigationSearchField
  search: NavigationSearch
}): React.JSX.Element {
  return (
    <span className="navigation-match">
      <SearchHighlight
        text={text}
        terms={
          search.field === 'all' || search.field === field
            ? navigationSearchTerms(search.query)
            : []
        }
      />
    </span>
  )
}
