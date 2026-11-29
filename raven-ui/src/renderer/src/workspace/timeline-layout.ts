import type { ActivityRun } from '../../../shared/activities'
import type { AgentRun } from '../../../shared/agent'
import { timelineAnnotations, type TimelineLayout } from '../../../shared/timeline'
import type { TimelineEditorBlock } from './timeline-editor'

export function restoreTimelineBlocks(layout: TimelineLayout): TimelineEditorBlock[] {
  return [
    ...layout.gaps.flatMap((gap): TimelineEditorBlock[] => [
      { id: crypto.randomUUID(), type: 'text', text: gap.text },
      'activityId' in gap
        ? { id: crypto.randomUUID(), type: 'anchor', activityId: gap.activityId }
        : {
            id: crypto.randomUUID(),
            type: 'agent-anchor',
            ...('turnId' in gap ? { turnId: gap.turnId } : { runId: gap.agentRunId })
          }
    ]),
    { id: crypto.randomUUID(), type: 'text', text: layout.trailingText }
  ]
}

export function saveTimelineLayout(
  blocks: TimelineEditorBlock[],
  runs: ActivityRun[],
  view: TimelineLayout['view'],
  agentRuns: AgentRun[] = []
): TimelineLayout {
  const byCard = new Map(runs.map((run) => [run.cardId, run]))
  const gaps: TimelineLayout['gaps'] = []
  let pending = ''
  for (const block of blocks) {
    if (block.type === 'text') {
      const next = timelineAnnotations(block.text)
      if (pending && next && !pending.endsWith('\n') && !next.startsWith('\n')) pending += '\n'
      pending += next
    } else if (block.type === 'agent-anchor') {
      const run = agentRuns.find(
        (run) => run.id === block.runId || (block.turnId && run.turnId === block.turnId)
      )
      const turnId = run?.turnId ?? block.turnId
      if (pending && (turnId || block.runId))
        gaps.push(turnId ? { turnId, text: pending } : { agentRunId: block.runId!, text: pending })
      pending = ''
    } else {
      const activityId =
        block.type === 'anchor' ? block.activityId : byCard.get(block.id)?.activityId
      if (activityId) {
        if (pending) gaps.push({ activityId, text: pending })
        pending = ''
      }
    }
  }
  return { version: 2, gaps, trailingText: pending, view }
}

/** Freeze the current notes before a newly started agent turn, just like executing a manual card. */
export function anchorAgentNotes(
  blocks: TimelineEditorBlock[],
  runs: AgentRun[]
): TimelineEditorBlock[] {
  let next = blocks
  for (const run of [...runs].sort(
    (a, b) => (Date.parse(a.startedAt ?? '') || 0) - (Date.parse(b.startedAt ?? '') || 0)
  )) {
    if (
      next.some(
        (block) =>
          block.type === 'agent-anchor' &&
          (block.runId === run.id || (run.turnId && block.turnId === run.turnId))
      )
    )
      continue
    const last = next.at(-1)
    if (last?.type !== 'text') continue
    const notes = timelineAnnotations(last.text)
    if (!notes) continue
    const line = last.text.slice(last.text.lastIndexOf('\n') + 1)
    next = [
      ...next.slice(0, -1),
      { ...last, text: notes },
      { id: crypto.randomUUID(), type: 'agent-anchor', runId: run.id, turnId: run.turnId },
      { id: crypto.randomUUID(), type: 'text', text: line.startsWith('#') ? '' : line }
    ]
  }
  return next
}
