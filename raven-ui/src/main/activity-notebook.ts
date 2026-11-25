import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  defaultActivityNotebookLayout,
  readActivityNotebookLayout,
  validActivityNotebookLayout,
  type ActivityNotebookLayout
} from '../shared/activity-notebook'

export function createActivityNotebookStore(directory: string): {
  get: (profile: string, conversationId: string) => ActivityNotebookLayout
  save: (profile: string, conversationId: string, value: unknown) => void
} {
  function file(profile: string, conversationId: string): string {
    if (![profile, conversationId].every((id) => /^[\w-]{1,100}$/.test(id)))
      throw new Error('Invalid profile or conversation.')
    return join(directory, profile, `${conversationId}.json`)
  }
  return {
    get(profile, conversationId) {
      let saved: unknown
      try {
        saved = JSON.parse(readFileSync(file(profile, conversationId), 'utf8'))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
          return defaultActivityNotebookLayout()
        throw error
      }
      const layout = readActivityNotebookLayout(saved)
      if (!layout) throw new Error('The saved activity editor layout is invalid.')
      return layout
    },
    save(profile, conversationId, value) {
      if (!validActivityNotebookLayout(value)) throw new Error('Invalid activity editor layout.')
      const target = file(profile, conversationId)
      mkdirSync(dirname(target), { recursive: true })
      const temporary = `${target}.${randomUUID()}.tmp`
      try {
        writeFileSync(temporary, JSON.stringify(value, null, 2), 'utf8')
        renameSync(temporary, target)
      } finally {
        rmSync(temporary, { force: true })
      }
    }
  }
}
