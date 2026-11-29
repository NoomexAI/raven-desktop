import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { validTimelineLayout, type TimelineSnapshot } from '../../shared/timeline'
import type { createTimelineStore } from '../timeline'

const filename = 'timelines.json'
const version = 1
const maxBytes = 32 * 1024 ** 2

export async function snapshotTimelines(
  store: ReturnType<typeof createTimelineStore>,
  profileId: string,
  conversationIds: string[]
): Promise<{ version: number; layouts: TimelineSnapshot[] }> {
  const layouts: TimelineSnapshot[] = []
  if (conversationIds.length) await store.flush()
  let bytes = Buffer.byteLength(JSON.stringify({ version, layouts }))
  for (const conversationId of conversationIds) {
    const snapshot = { conversationId, layout: await store.readSaved(profileId, conversationId) }
    bytes += Buffer.byteLength(JSON.stringify(snapshot)) + (layouts.length ? 1 : 0)
    if (bytes > maxBytes) throw new Error('The packed timelines are too large.')
    layouts.push(snapshot)
  }
  return { version, layouts }
}

export async function readPackTimelines(
  directory: string,
  conversationIds: string[]
): Promise<TimelineSnapshot[]> {
  if (!conversationIds.length) return []
  const file = join(directory, filename)
  if ((await stat(file)).size > maxBytes) throw new Error('The packed timelines are too large.')
  const payload = JSON.parse(await readFile(file, 'utf8'))
  const expected = new Set(conversationIds)
  const invalid = 'The pack has invalid conversation timelines.'
  if (payload?.version !== version || !Array.isArray(payload.layouts)) throw new Error(invalid)
  const layouts: TimelineSnapshot[] = []
  for (const item of payload.layouts) {
    const { conversationId, layout } = item ?? {}
    if (
      !expected.delete(conversationId) ||
      !/^[\w-]{1,100}$/.test(conversationId) ||
      (layout !== null && !validTimelineLayout(layout))
    )
      throw new Error(invalid)
    layouts.push({ conversationId, layout })
  }
  if (expected.size) throw new Error(invalid)
  return layouts
}
