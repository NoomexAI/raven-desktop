import { createContext } from 'react'
import type { ActivitySearchField } from './activity-search'

export const SearchHighlightContext = createContext<readonly string[]>([])
export const SearchHighlightFieldContext = createContext<ActivitySearchField>('all')
export const SearchHighlightContentContext = createContext<'name' | 'result' | 'body'>('body')
