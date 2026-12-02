import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Profile, ProfileResourceCounts } from '../shared/profiles'

// The installed Raven version stores one metadata descriptor per resource.
const knowledgeStorage = { directory: 'knowledge_base', schema: 1, identity: 'name' }
const conversationStorage = { directory: 'conversations', schema: 3, identity: 'conversation_id' }

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

async function countResources(
  data: string,
  storage: typeof knowledgeStorage
): Promise<number | null> {
  try {
    const directory = join(data, storage.directory)
    if (!(await lstat(directory)).isDirectory()) return null
    const entries = await readdir(directory, { withFileTypes: true })
    let count = 0
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.deleting-')) continue
      const path = join(directory, entry.name, 'metadata.json')
      try {
        if (!(await lstat(path)).isFile()) continue
        const metadata = JSON.parse(await readFile(path, 'utf8'))
        if (
          metadata?.schema_version === storage.schema &&
          metadata[storage.identity] === entry.name
        )
          count++
      } catch (error) {
        if (!isMissing(error) && !(error instanceof SyntaxError)) throw error
      }
    }
    return count
  } catch (error) {
    return isMissing(error) ? 0 : null
  }
}

export async function readProfileResourceCounts(
  home: string,
  profiles: Profile[]
): Promise<Record<string, ProfileResourceCounts>> {
  const counts: Record<string, ProfileResourceCounts> = {}
  for (const profile of profiles) {
    const root = join(home, profile.id)
    const data = join(root, 'data')
    try {
      if (!(await lstat(root)).isDirectory() || !(await lstat(data)).isDirectory()) {
        counts[profile.id] = { knowledges: null, conversations: null }
        continue
      }
      const [knowledges, conversations] = await Promise.all([
        countResources(data, knowledgeStorage),
        countResources(data, conversationStorage)
      ])
      counts[profile.id] = { knowledges, conversations }
    } catch (error) {
      const count = isMissing(error) ? 0 : null
      counts[profile.id] = { knowledges: count, conversations: count }
    }
  }
  return counts
}
