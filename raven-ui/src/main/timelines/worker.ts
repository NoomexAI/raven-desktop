import { parentPort, workerData } from 'node:worker_threads'
import { join } from 'node:path'
import { TimelineDatabase } from './database'
import type { TimelineReply, TimelineRequest } from './protocol'

const port = parentPort!
const directory = (workerData as { directory: string }).directory
const profiles = new Map<string, TimelineDatabase>()

function database(profile: string): TimelineDatabase {
  let db = profiles.get(profile)
  if (!db) {
    db = new TimelineDatabase(join(directory, profile))
    profiles.set(profile, db)
  }
  return db
}

port.on('message', (request: TimelineRequest) => {
  const reply: TimelineReply = { id: request.id }
  try {
    if (request.kind === 'get' || request.kind === 'save') {
      if (![request.profile, request.conversationId].every((id) => /^[\w-]{1,100}$/.test(id)))
        throw new Error('Invalid profile or conversation.')
      const db = database(request.profile)
      if (request.kind === 'get') reply.layout = db.get(request.conversationId)
      else db.save(request.conversationId, request.layout)
    } else if (request.kind === 'replace') {
      if (!/^[\w-]{1,100}$/.test(request.profile)) throw new Error('Invalid profile.')
      database(request.profile).replace(request.snapshots)
    } else if (request.kind === 'close') {
      const failures: unknown[] = []
      for (const db of profiles.values()) {
        try {
          db.close()
        } catch (error) {
          failures.push(error)
        }
      }
      profiles.clear()
      if (failures.length) throw failures[0]
    }
  } catch (error) {
    reply.error = error instanceof Error ? error.message : String(error)
  }
  port.postMessage(reply)
  if (request.kind === 'close') port.close()
})
