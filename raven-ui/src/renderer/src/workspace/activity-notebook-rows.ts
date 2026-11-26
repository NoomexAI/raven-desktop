import { activityAnnotations } from '../../../shared/activity-notebook'
import type { ActivityRun } from '../../../shared/activities'
import {
  activityTextAnchors,
  activityEditorLine,
  type ActivityEditorBlock,
  type ActivityEditorCursor
} from './activity-editor'
import type { ActivityTimelineEntry } from './activity-timeline'
import type { ActivityCommentLocation } from './activity-comments'

type RowBase = { id: string; hidden: boolean; groupId?: string }
export type ActivityNotebookRow = RowBase &
  (
    | {
        kind: 'comment'
        text: string
        location: ActivityCommentLocation
        editorOffset?: number
      }
    | {
        kind: 'spacer'
        lines: number
        editorOffset?: number
        lastInput?: boolean
        inputGuide?: boolean
        text?: string
      }
    | { kind: 'activity'; entry: ActivityTimelineEntry }
    | { kind: 'draft'; block: Extract<ActivityEditorBlock, { type: 'tool' }> }
    | {
        kind: 'editor'
        block: Extract<ActivityEditorBlock, { type: 'text' }>
        prefix: string
        suffix: string
        inputGuide: boolean
        commentAllowed: boolean
        initialNeedsBreak: boolean
      }
  )

export function activityNotebookRows(
  blocks: ActivityEditorBlock[],
  cards: ActivityTimelineEntry[],
  runs: ActivityRun[],
  visibleIds: ReadonlySet<string>,
  visibleDraftIds: ReadonlySet<string>,
  searching: boolean,
  cursor?: ActivityEditorCursor
): ActivityNotebookRow[] {
  const rows: ActivityNotebookRow[] = []
  let groupId: string | undefined
  let afterBlock = false
  const byCard = new Map(runs.map((run) => [run.cardId, run]))
  const anchors = activityTextAnchors(
    blocks,
    new Set(
      cards.flatMap((entry) =>
        entry.kind === 'activity'
          ? [entry.run?.cardId, entry.activity?.activity_id].filter((id): id is string =>
              Boolean(id)
            )
          : [entry.id, ...(entry.run ? [`agent-${entry.run.id}`] : [])]
      )
    )
  )
  const anchored = new Set<string>()
  function annotations(
    block: Extract<ActivityEditorBlock, { type: 'text' }>,
    hidden: boolean
  ): void {
    const text = activityAnnotations(block.text)
    if (!text) return
    const lines = text.split('\n')
    if (text.endsWith('\n')) lines.pop()
    let blanks = 0
    function flush(index: number): void {
      if (blanks)
        rows.push({
          id: `${block.id}:space:${index}`,
          kind: 'spacer',
          lines: blanks,
          hidden,
          groupId
        })
      blanks = 0
    }
    let offset = 0
    const sourceLines = block.text.split('\n')
    lines.forEach((line, index) => {
      const location = { blockId: block.id, offset }
      offset += sourceLines[index].length + 1
      if (!line.startsWith('#')) {
        groupId = undefined
        afterBlock = false
        blanks++
        return
      }
      flush(index)
      groupId = `${block.id}:comment:${index}`
      afterBlock = true
      rows.push({ id: groupId, kind: 'comment', text: line, location, hidden: false, groupId })
    })
    flush(lines.length)
  }
  for (const entry of cards) {
    const before =
      entry.kind === 'activity'
        ? (anchors.get(entry.run?.cardId ?? '') ?? anchors.get(entry.activity?.activity_id ?? ''))
        : (anchors.get(entry.id) ?? anchors.get(`agent-${entry.run?.id}`))
    if (before) {
      anchored.add(before.id)
      annotations(before, !visibleIds.has(entry.id))
    }
    rows.push({ id: entry.id, kind: 'activity', entry, hidden: !visibleIds.has(entry.id), groupId })
    afterBlock = true
  }
  blocks.forEach((block, index) => {
    if (block.type === 'text') {
      if (anchored.has(block.id)) return
      if (index === blocks.length - 1) {
        const initialNeedsBreak = afterBlock || Boolean(groupId)
        const selected = activityEditorLine(
          block.text,
          cursor?.blockId === block.id ? cursor.offset : block.text.length
        )
        let offset = 0
        const lines = block.text.split('\n')
        lines.forEach((line, lineIndex) => {
          const preview = Boolean(groupId || afterBlock)
          if (offset === selected.start) {
            rows.push({
              id: block.id,
              kind: 'editor',
              block: { ...block, text: line },
              prefix: block.text.slice(0, offset),
              suffix: block.text.slice(offset + line.length),
              inputGuide: preview,
              commentAllowed: !afterBlock && !groupId,
              initialNeedsBreak,
              hidden: false,
              groupId
            })
          } else if (line.startsWith('#')) {
            rows.push({
              id: `${block.id}:comment:${lineIndex}`,
              kind: 'comment',
              text: line,
              location: { blockId: block.id, offset },
              hidden: false,
              groupId: `${block.id}:comment:${lineIndex}`,
              editorOffset: offset + line.length
            })
          } else {
            rows.push({
              id: `${block.id}:pending:${lineIndex}`,
              kind: 'spacer',
              lines: 1,
              hidden: false,
              groupId,
              editorOffset: offset,
              lastInput: lineIndex === lines.length - 1,
              inputGuide: preview,
              text: line
            })
          }
          if (line.startsWith('#')) {
            groupId = `${block.id}:comment:${lineIndex}`
            afterBlock = true
          } else if (!line && lineIndex < lines.length - 1) {
            groupId = undefined
            afterBlock = false
          }
          offset += line.length + 1
        })
      } else annotations(block, false)
    } else if (block.type === 'tool' && !byCard.has(block.id)) {
      rows.push({
        id: block.id,
        kind: 'draft',
        block,
        hidden: !visibleDraftIds.has(block.id),
        groupId
      })
      afterBlock = true
    }
  })
  if (searching) {
    const matchingGroups = new Set(
      rows
        .filter((row) => (row.kind === 'activity' || row.kind === 'draft') && !row.hidden)
        .map((row) => row.groupId)
    )
    for (const row of rows) if (row.kind === 'comment') row.hidden = !matchingGroups.has(row.id)
  }
  return rows
}

export function notebookRowHidden(
  row: ActivityNotebookRow,
  isExpanded: (id: string) => boolean
): boolean {
  return (
    row.hidden ||
    Boolean(
      row.kind !== 'comment' && row.kind !== 'editor' && row.groupId && !isExpanded(row.groupId)
    )
  )
}

export function notebookTimelineConnections(
  rows: ActivityNotebookRow[],
  isExpanded: (id: string) => boolean
): Set<string> {
  const visible = rows.filter((row) => !notebookRowHidden(row, isExpanded))
  const connected = new Set<string>()
  for (let index = 0; index < visible.length - 1; index++) {
    const current = visible[index]
    const next = visible[index + 1]
    if (
      (current.kind === 'activity' || current.kind === 'draft') &&
      (next.kind === 'activity' || next.kind === 'draft')
    )
      connected.add(current.id)
  }
  return connected
}
