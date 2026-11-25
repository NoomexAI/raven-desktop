import type { ActivityRun } from '../../../shared/activities'
import { activityAnnotations, type ActivityNotebookLayout } from '../../../shared/activity-notebook'
import type { ActivityEditorBlock } from './activity-editor'

export function restoreNotebookBlocks(layout: ActivityNotebookLayout): ActivityEditorBlock[] {
  return [
    ...layout.gaps.flatMap(({ activityId, text }): ActivityEditorBlock[] => [
      { id: crypto.randomUUID(), type: 'text', text },
      { id: crypto.randomUUID(), type: 'anchor', activityId }
    ]),
    { id: crypto.randomUUID(), type: 'text', text: layout.trailingText }
  ]
}

export function saveNotebookLayout(
  blocks: ActivityEditorBlock[],
  runs: ActivityRun[],
  view: ActivityNotebookLayout['view']
): ActivityNotebookLayout {
  const byCard = new Map(runs.map((run) => [run.cardId, run]))
  const gaps: ActivityNotebookLayout['gaps'] = []
  let pending = ''
  for (const block of blocks) {
    if (block.type === 'text') {
      const next = activityAnnotations(block.text)
      if (pending && next && !pending.endsWith('\n') && !next.startsWith('\n')) pending += '\n'
      pending += next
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
