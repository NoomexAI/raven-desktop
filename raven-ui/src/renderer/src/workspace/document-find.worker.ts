import { matchSections, type FindOptions } from './document-find'
import type { KnowledgeSection } from '../../../shared/navigation'

self.onmessage = (
  event: MessageEvent<{ id: number; sections: KnowledgeSection[]; options: FindOptions }>
): void => {
  const { id, sections, options } = event.data
  self.postMessage({ id, hits: matchSections(sections, options) })
}
