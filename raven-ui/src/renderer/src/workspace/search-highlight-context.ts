import { createContext } from 'react'
import type { TimelineSearchField } from './timeline-search'

export const SearchHighlightContext = createContext<readonly string[]>([])
export const SearchHighlightFieldContext = createContext<TimelineSearchField>('all')
export const SearchHighlightContentContext = createContext<'name' | 'result' | 'body'>('body')
