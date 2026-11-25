import { activityTools, type ActivityInput } from '../../../shared/activities'
import { activityInputFromRecord, activityResultTitle, activitySummary } from './activity-content'
import { activityHeaderTitle, activityResultSummary } from './activity-result-summary'
import { agentTurnSummary } from './agent-turn-summary'
import type { ActivityTimelineEntry } from './activity-timeline'
import { formatResourceDate } from '../components/resourceDate'

export type ActivitySearchField = 'all' | 'name' | 'result' | 'date' | 'number'
export type ActivitySearch = {
  query: string
  kind: 'all' | 'manual' | 'agent'
  field: ActivitySearchField
}

function matchesQuery(
  search: ActivitySearch,
  name: string,
  date = '',
  sequence?: number,
  result = '',
  body = ''
): boolean {
  const query = search.query.trim().toLocaleLowerCase()
  const field = search.field ?? 'all'
  if (!query) return true
  const number = /^(?:#\s*|activity\s+)?(\d+)$/.exec(query)
  if (field === 'number') return !!number && sequence === Number(number[1])
  if (field === 'all' && number) {
    if (sequence === Number(number[1])) return true
    // Short numbers identify activities; longer bare numbers can also match a date's year.
    if (!/^\d{4,}$/.test(query)) return false
  }
  const text =
    field === 'name'
      ? name
      : field === 'result'
        ? result
        : field === 'date'
          ? date
          : `${name} ${result} ${date} ${body}`
  const normalized = text.toLocaleLowerCase()
  return query.split(/\s+/).every((term) => normalized.includes(term))
}

function manualName(input: ActivityInput): string {
  return activityTools[input.kind].label
}

function manualBody(input: ActivityInput): string {
  return `${input.kind} ${activityTools[input.kind].command} ${activitySummary(input.kind, input.fields)}`
}

export function activityDraftMatchesSearch(input: ActivityInput, search: ActivitySearch): boolean {
  return (
    search.kind !== 'agent' &&
    matchesQuery(search, manualName(input), '', undefined, '', manualBody(input))
  )
}

export function activityMatchesSearch(
  entry: ActivityTimelineEntry,
  search: ActivitySearch
): boolean {
  if (search.kind === 'manual' && entry.kind !== 'activity') return false
  if (search.kind === 'agent' && entry.kind !== 'agent') return false
  if (!search.query.trim()) return true

  const dates =
    entry.kind === 'activity'
      ? [entry.activity?.started_at, entry.activity?.recorded_at, entry.run?.startedAt]
      : [entry.turn?.committed_at, entry.run?.startedAt]
  const dateText = dates
    .filter((date): date is string => !!date)
    .map((date) => {
      return Number.isNaN(Date.parse(date)) ? date : `${date} ${formatResourceDate(date)}`
    })
    .join(' ')
  let name: string
  let result = ''
  let body: string
  if (entry.kind === 'agent') {
    const summary = agentTurnSummary(entry.turn, entry.run)
    name = 'Agent message'
    body = entry.turn?.user_query ?? entry.run?.query ?? ''
    if (entry.turn?.result || entry.run?.status === 'completed')
      result = `${summary.title} ${summary.description}`
  } else {
    const input = entry.run?.input ?? activityInputFromRecord(entry.activity!)
    name = activityHeaderTitle(input, entry.activity, entry.run)
    body = manualBody(input)
    if (entry.activity || entry.run?.activityId) {
      const summary = activityResultSummary(input, entry.activity, entry.run)
      result = `${activityResultTitle(input, entry.activity, entry.run?.result)} ${summary.description}`
    }
  }
  return matchesQuery(
    search,
    name,
    dateText,
    entry.kind === 'activity' ? (entry.activity?.sequence ?? entry.run?.sequence) : undefined,
    result,
    body
  )
}
