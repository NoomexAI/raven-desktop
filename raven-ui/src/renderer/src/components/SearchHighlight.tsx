import { useContext, type ReactNode } from 'react'
import {
  SearchHighlightContext,
  SearchHighlightFieldContext,
  SearchHighlightContentContext
} from '../workspace/search-highlight-context'
import type { TimelineSearchField } from '../workspace/timeline-search'
import { searchHighlightParts } from '../workspace/search-highlights'

export function SearchHighlight({
  text,
  terms,
  field
}: {
  text: string
  terms?: readonly string[]
  field?: Exclude<TimelineSearchField, 'all'>
}): ReactNode {
  const inheritedTerms = useContext(SearchHighlightContext)
  const selectedField = useContext(SearchHighlightFieldContext)
  const contentField = useContext(SearchHighlightContentContext)
  const activeTerms =
    terms ??
    (selectedField === 'all' || selectedField === (field ?? contentField) ? inheritedTerms : [])
  return searchHighlightParts(text, activeTerms).map((part, index) =>
    part.matched ? <mark key={index}>{part.text}</mark> : part.text
  )
}
