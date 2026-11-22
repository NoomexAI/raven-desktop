import { createContext } from 'react'
import type { ViewerDocument } from './viewer'

export const ViewerContext = createContext<((document: ViewerDocument) => void) | undefined>(
  undefined
)
