import type { KnowledgeSection } from '../../../shared/navigation'
import type { FindOptions, TextHit } from './document-find'

export function createFindMatcher(options: FindOptions): {
  match: (sections: KnowledgeSection[]) => Promise<TextHit[]>
  close: () => void
} {
  const worker = new Worker(new URL('./document-find.worker.ts', import.meta.url), {
    type: 'module'
  })
  let id = 0
  let closed = false
  const pending = new Map<
    number,
    { resolve: (hits: TextHit[]) => void; reject: (error: Error) => void }
  >()
  worker.onmessage = (event: MessageEvent<{ id: number; hits: TextHit[] }>): void => {
    pending.get(event.data.id)?.resolve(event.data.hits)
    pending.delete(event.data.id)
  }
  const close = (): void => {
    closed = true
    worker.terminate()
    pending.forEach(({ reject }) => reject(new Error('Search stopped.')))
    pending.clear()
  }
  worker.onerror = close
  return {
    match: (sections) =>
      new Promise((resolve, reject) => {
        if (closed) {
          reject(new Error('Search worker is unavailable.'))
          return
        }
        pending.set(++id, { resolve, reject })
        worker.postMessage({ id, sections, options })
      }),
    close
  }
}
