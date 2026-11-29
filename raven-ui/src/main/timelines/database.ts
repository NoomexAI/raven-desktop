import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  validTimelineLayout,
  type TimelineGap,
  type TimelineLayout,
  type TimelineSnapshot
} from '../../shared/timeline'

const schemaVersion = 1
const lockTimeoutMs = 5000

function anchor(gap: TimelineGap): [string, string] {
  if ('activityId' in gap) return ['activity', gap.activityId]
  if ('turnId' in gap) return ['turn', gap.turnId]
  return ['run', gap.agentRunId]
}

/** Synchronous SQLite operations belong exclusively to the timeline worker. */
export class TimelineDatabase {
  private readonly db: DatabaseSync

  constructor(directory: string) {
    mkdirSync(directory, { recursive: true })
    this.db = new DatabaseSync(join(directory, 'timeline.sqlite3'))
    try {
      this.db.exec(`PRAGMA busy_timeout = ${lockTimeoutMs}`)
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version !== 0 && version !== schemaVersion)
        throw new Error(`Unsupported timeline database schema version: ${version}.`)
      const mode = this.db.prepare('PRAGMA journal_mode = WAL').get()?.journal_mode
      if (mode !== 'wal') throw new Error('Could not enable timeline write-ahead logging.')
      this.db.exec(`
        PRAGMA synchronous = FULL;
        PRAGMA foreign_keys = ON;
        PRAGMA wal_autocheckpoint = 1000;
        BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS timelines (
          conversation_id TEXT PRIMARY KEY,
          trailing_text TEXT NOT NULL,
          all_expanded INTEGER CHECK (all_expanded IN (0, 1)),
          headers_expanded INTEGER NOT NULL CHECK (headers_expanded IN (0, 1)),
          compact INTEGER NOT NULL CHECK (compact IN (0, 1))
        ) STRICT;
        CREATE TABLE IF NOT EXISTS timeline_gaps (
          conversation_id TEXT NOT NULL REFERENCES timelines(conversation_id) ON DELETE CASCADE,
          anchor_kind TEXT NOT NULL CHECK (anchor_kind IN ('activity', 'turn', 'run')),
          anchor_id TEXT NOT NULL,
          position INTEGER NOT NULL CHECK (position >= 0),
          text TEXT NOT NULL,
          PRIMARY KEY (conversation_id, anchor_kind, anchor_id)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS timeline_gap_order ON timeline_gaps(conversation_id, position);
        PRAGMA user_version = ${schemaVersion};
        COMMIT;
      `)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  private read(conversationId: string): TimelineLayout | undefined {
    const timeline = this.db
      .prepare('SELECT * FROM timelines WHERE conversation_id = ?')
      .get(conversationId)
    if (!timeline) return undefined
    const gaps = this.db
      .prepare(
        'SELECT anchor_kind, anchor_id, text FROM timeline_gaps WHERE conversation_id = ? ORDER BY position'
      )
      .all(conversationId)
      .map((row): TimelineGap => {
        const text = String(row.text),
          id = String(row.anchor_id)
        if (row.anchor_kind === 'activity') return { text, activityId: id }
        if (row.anchor_kind === 'turn') return { text, turnId: id }
        if (row.anchor_kind === 'run') return { text, agentRunId: id }
        throw new Error('Invalid timeline annotation anchor.')
      })
    const layout: TimelineLayout = {
      version: 2,
      gaps,
      trailingText: String(timeline.trailing_text),
      view: {
        ...(timeline.all_expanded === null ? {} : { allExpanded: timeline.all_expanded === 1 }),
        headersExpanded: timeline.headers_expanded === 1,
        compact: timeline.compact === 1
      }
    }
    if (!validTimelineLayout(layout))
      throw new Error('The saved timeline editor layout is invalid.')
    return layout
  }

  get(conversationId: string): TimelineLayout | null {
    this.db.exec('BEGIN')
    let saved: TimelineLayout | undefined
    try {
      saved = this.read(conversationId)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return saved ?? null
  }

  save(conversationId: string, layout: TimelineLayout): void {
    if (!validTimelineLayout(layout)) throw new Error('Invalid timeline editor layout.')
    this.transaction(() => this.write(conversationId, layout))
  }

  replace(snapshots: TimelineSnapshot[]): void {
    this.transaction(() => {
      const remove = this.db.prepare('DELETE FROM timelines WHERE conversation_id = ?')
      for (const { conversationId, layout } of snapshots) {
        if (layout === null) remove.run(conversationId)
        else this.write(conversationId, layout)
      }
    })
  }

  private transaction(action: () => void): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      action()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private write(conversationId: string, layout: TimelineLayout): void {
    const previous = this.read(conversationId)
    this.db
      .prepare(
        `
          INSERT INTO timelines VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(conversation_id) DO UPDATE SET
            trailing_text = excluded.trailing_text, all_expanded = excluded.all_expanded,
            headers_expanded = excluded.headers_expanded, compact = excluded.compact
          WHERE trailing_text IS NOT excluded.trailing_text OR all_expanded IS NOT excluded.all_expanded
            OR headers_expanded IS NOT excluded.headers_expanded OR compact IS NOT excluded.compact
        `
      )
      .run(
        conversationId,
        layout.trailingText,
        layout.view.allExpanded === undefined ? null : Number(layout.view.allExpanded),
        Number(layout.view.headersExpanded),
        Number(layout.view.compact)
      )
    const old = new Map(
      (previous?.gaps ?? []).map((gap, position) => {
        const [kind, id] = anchor(gap)
        return [`${kind}:${id}`, { position, text: gap.text }]
      })
    )
    const upsert = this.db.prepare(`
          INSERT INTO timeline_gaps VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(conversation_id, anchor_kind, anchor_id)
          DO UPDATE SET position = excluded.position, text = excluded.text
        `)
    layout.gaps.forEach((gap, position) => {
      const [kind, id] = anchor(gap),
        key = `${kind}:${id}`,
        existing = old.get(key)
      if (!existing || existing.position !== position || existing.text !== gap.text)
        upsert.run(conversationId, kind, id, position, gap.text)
      old.delete(key)
    })
    const remove = this.db.prepare(
      'DELETE FROM timeline_gaps WHERE conversation_id = ? AND anchor_kind = ? AND anchor_id = ?'
    )
    for (const key of old.keys()) {
      const separator = key.indexOf(':')
      remove.run(conversationId, key.slice(0, separator), key.slice(separator + 1))
    }
  }

  close(): void {
    try {
      this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
    } finally {
      this.db.close()
    }
  }
}
