import { sanitizeTimelineText } from '../../../shared/timeline'
import { timelineEditorLine, type TimelineEditorBlock } from './timeline-editor'
import { isTimelineCardRow, type TimelineCardRow, type TimelineRow } from './timeline-rows'

export type TimelineCommentLocation = { blockId: string; offset: number }

function commentLine(content: string): string {
  return sanitizeTimelineText('# ' + content.replace(/\r\n?|\n/g, ' ').trim())
}

/** Edit only the heading text; its anchors, activities and line boundaries stay intact. */
export function changeTimelineComment(
  blocks: TimelineEditorBlock[],
  location: TimelineCommentLocation,
  content: string | null
): TimelineEditorBlock[] {
  return blocks.map((block) => {
    if (block.type !== 'text' || block.id !== location.blockId) return block
    const { start, end } = timelineEditorLine(block.text, location.offset)
    if (start !== location.offset || !block.text.slice(start, end).startsWith('#')) return block
    const heading = content === null ? '' : commentLine(content)
    return { ...block, text: block.text.slice(0, start) + heading + block.text.slice(end) }
  })
}

export function timelineBlockHeading(
  rows: TimelineRow[],
  row: TimelineCardRow
): Extract<TimelineRow, { kind: 'comment' }> | undefined {
  if (!row.groupId) return undefined
  return rows.find(
    (candidate): candidate is Extract<TimelineRow, { kind: 'comment' }> =>
      candidate.kind === 'comment' && candidate.id === row.groupId
  )
}

/** Find the first entry using the underlying timeline, including rows hidden by search. */
export function timelineBlockStart(rows: TimelineRow[], row: TimelineCardRow): TimelineCardRow {
  let first = row
  for (let index = rows.indexOf(row) - 1; index >= 0; index--) {
    const previous = rows[index]
    if (!isTimelineCardRow(previous) || previous.groupId !== row.groupId) break
    first = previous
  }
  return first
}

/** Attach a new heading to the first entry without changing the order of the timeline. */
export function addTimelineBlockComment(
  blocks: TimelineEditorBlock[],
  rows: TimelineRow[],
  first: TimelineCardRow,
  content: string
): TimelineEditorBlock[] {
  if (!content.trim()) return blocks
  const heading = commentLine(content)
  const note = blocks.find((block) => block.id === first.noteBlockId)
  if (note?.type === 'text') {
    const separator = note.text && !note.text.endsWith('\n') ? '\n' : ''
    return blocks.map((block) =>
      block === note ? { ...note, text: note.text + separator + heading } : block
    )
  }

  const text: TimelineEditorBlock = { id: crypto.randomUUID(), type: 'text', text: heading }
  if (first.kind === 'draft') {
    const index = blocks.findIndex((block) => block.id === first.block.id)
    if (index < 0) return blocks
    return [...blocks.slice(0, index), text, ...blocks.slice(index)]
  }

  const entry = first.entry
  let anchor: TimelineEditorBlock
  if (entry.kind === 'agent') {
    anchor = {
      id: crypto.randomUUID(),
      type: 'agent-anchor',
      turnId: entry.turn?.turn_id ?? entry.run?.turnId,
      runId: entry.run?.id
    }
  } else {
    const activityId = entry.activity?.activity_id ?? entry.run?.activityId
    if (activityId) anchor = { id: crypto.randomUUID(), type: 'anchor', activityId }
    // A live manual run may have no saved activity ID yet.
    else if (entry.run) anchor = { id: entry.run.cardId, type: 'tool', input: entry.run.input }
    else return blocks
  }

  // Older entries may lack a local anchor. Insert ahead of the next entry with
  // local state, keeping its notes and anchor together.
  const next = rows
    .slice(rows.indexOf(first) + 1)
    .find(
      (row): row is TimelineCardRow =>
        isTimelineCardRow(row) && !!(row.noteBlockId || row.kind === 'draft')
    )
  const nextId = next?.noteBlockId ?? (next?.kind === 'draft' ? next.block.id : undefined)
  const index = nextId ? blocks.findIndex((block) => block.id === nextId) : blocks.length - 1
  if (index < 0) return blocks
  return [...blocks.slice(0, index), text, anchor, ...blocks.slice(index)]
}
