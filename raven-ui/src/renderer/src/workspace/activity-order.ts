import type { ActivityRun } from '../../../shared/activities'
import type { ActivityNotebookRow } from './activity-notebook-rows'

/** A retry replaces its failed attempt in the editor, keeping the original card position. */
export function latestActivityRuns(runs: ActivityRun[]): ActivityRun[] {
  return [...new Map(runs.map((run) => [run.cardId, run])).values()]
}

/** Hidden and collapsed cards still block later cards until recorded or removed. */
export function firstPendingActivity(rows: ActivityNotebookRow[]): string | undefined {
  return rows.find(
    (row) =>
      row.kind === 'draft' ||
      (row.kind === 'activity' &&
        row.entry.kind === 'activity' &&
        !row.entry.activity &&
        !row.entry.run?.activityId)
  )?.id
}
