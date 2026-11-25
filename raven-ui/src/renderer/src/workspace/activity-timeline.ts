import type { ActivityRecord, ActivityRun } from '../../../shared/activities'
import type { AgentRun, AgentTurn } from '../../../shared/agent'

export type ActivityTimelineEntry =
  | { kind: 'activity'; id: string; activity?: ActivityRecord; run?: ActivityRun }
  | { kind: 'agent'; id: string; turn?: AgentTurn; run?: AgentRun }

/** Recorded activities and committed turns share one chronological timeline. */
export function activityTimeline(
  activities: ActivityRecord[],
  runs: ActivityRun[],
  turns: AgentTurn[],
  agentRuns: AgentRun[]
): ActivityTimelineEntry[] {
  const byActivity = new Map(
    runs.filter((run) => run.activityId).map((run) => [run.activityId!, run])
  )
  const byOperation = new Map(
    runs.filter((run) => run.operationId).map((run) => [run.operationId!, run])
  )
  const matchedRuns = new Set<string>()
  const entries: ActivityTimelineEntry[] = activities.map((activity) => {
    const run = byActivity.get(activity.activity_id) ?? byOperation.get(activity.operation_id)
    if (run) matchedRuns.add(run.id)
    return { kind: 'activity', id: run?.cardId ?? activity.activity_id, activity, run }
  })
  for (const run of runs)
    if (!run.removed && !matchedRuns.has(run.id))
      entries.push({ kind: 'activity', id: run.cardId, run })
  const byTurn = new Map(agentRuns.filter((run) => run.turnId).map((run) => [run.turnId!, run]))
  const saved = new Set(turns.map((turn) => turn.turn_id))
  for (const turn of turns)
    if (turn.result)
      entries.push({
        kind: 'agent',
        id: `agent-${turn.turn_id}`,
        turn,
        run: byTurn.get(turn.turn_id)
      })
  for (const run of agentRuns)
    if (!run.turnId || !saved.has(run.turnId))
      entries.push({ kind: 'agent', id: `agent-${run.turnId ?? run.id}`, run })
  function timestamp(entry: ActivityTimelineEntry): number {
    const value =
      entry.kind === 'agent'
        ? (entry.turn?.committed_at ?? entry.run?.startedAt)
        : (entry.activity?.started_at ?? entry.activity?.recorded_at ?? entry.run?.startedAt)
    const parsed = value ? Date.parse(value) : NaN
    return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
  }
  const turnTimes = new Map(
    entries
      .filter((entry) => entry.kind === 'agent' && entry.turn)
      .map((entry) => [entry.kind === 'agent' ? entry.turn!.turn_id : '', timestamp(entry)])
  )
  const ordered = entries.map((entry, index) => ({
    entry,
    index,
    time:
      entry.kind === 'activity' && entry.activity?.turn_id
        ? Math.min(
            timestamp(entry),
            turnTimes.get(entry.activity.turn_id) ?? Number.MAX_SAFE_INTEGER
          )
        : timestamp(entry)
  }))
  return ordered
    .sort((a, b) => {
      if (a.time !== b.time) return a.time - b.time
      if (a.entry.kind === 'activity' && b.entry.kind === 'activity')
        return (
          (a.entry.activity?.sequence ?? Number.MAX_SAFE_INTEGER) -
            (b.entry.activity?.sequence ?? Number.MAX_SAFE_INTEGER) || a.index - b.index
        )
      if (a.entry.kind !== b.entry.kind) {
        const activity =
          a.entry.kind === 'activity' ? a.entry : b.entry.kind === 'activity' ? b.entry : undefined
        const agent =
          a.entry.kind === 'agent' ? a.entry : b.entry.kind === 'agent' ? b.entry : undefined
        const turnId = agent?.turn?.turn_id ?? agent?.run?.turnId
        const consumed = Boolean(turnId && activity?.activity?.turn_id === turnId)
        return a.entry.kind === 'activity' ? (consumed ? -1 : 1) : consumed ? 1 : -1
      }
      return a.index - b.index
    })
    .map(({ entry }) => entry)
}
