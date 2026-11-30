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
    if (
      ('profile' in request && !/^[\w-]{1,100}$/.test(request.profile)) ||
      ('conversationId' in request && !/^[\w-]{1,100}$/.test(request.conversationId))
    )
      throw new Error('Invalid profile or conversation.')
    if (request.kind === 'get' || request.kind === 'save' || request.kind === 'touch') {
      const db = database(request.profile)
      if (request.kind === 'get') reply.layout = db.get(request.conversationId)
      else if (request.kind === 'save')
        reply.editedAt = db.save(request.conversationId, request.layout)
      else reply.editedAt = db.touch(request.conversationId)
    } else if (request.kind === 'recency') {
      reply.recency = database(request.profile).listRecency()
    } else if (request.kind === 'replace') {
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
