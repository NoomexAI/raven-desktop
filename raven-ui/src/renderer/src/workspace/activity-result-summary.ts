import {
  activityTools,
  type ActivityInput,
  type ActivityRecord,
  type ActivityRun
} from '../../../shared/activities'
import {
  activityResultTitle,
  liveActivityContent,
  record,
  records,
  type ActivityContent
} from './activity-content'
import { resultExcerpt } from './result-summary'

function countLabel(count: number | undefined, singular: string, plural = `${singular}s`): string {
  return count === undefined ? plural : `${count} ${count === 1 ? singular : plural}`
}

export function activityHeaderTitle(
  input: ActivityInput,
  activity?: ActivityRecord,
  run?: ActivityRun
): string {
  return activity || run?.activityId
    ? activityResultTitle(input, activity, run?.result)
    : activityTools[input.kind].label
}

export function activityResultSummary(
  input: ActivityInput,
  activity?: ActivityRecord,
  run?: ActivityRun
): { title: string; description: string } {
  const details = activity?.details ?? {}
  let content: ActivityContent = {}
  if (run) {
    try {
      content = liveActivityContent(run)
    } catch {
      // A malformed result is reported by the result body; keep its header readable.
    }
  }
  const list = (key: string): unknown[] | undefined =>
    Array.isArray(details[key]) ? details[key] : undefined
  const names = (items: unknown[] | undefined, field: string): string =>
    (items ?? [])
      .slice(0, 3)
      .map((item) => (typeof item === 'string' ? item : record(item)[field]))
      .filter(Boolean)
      .join(', ')
  let description: string
  switch (input.kind) {
    case 'list_knowledges': {
      const items = list('knowledges') ?? content.items
      description = [
        countLabel(items?.length, 'knowledge'),
        names(items, 'name') || names(items, 'safe_name')
      ]
        .filter(Boolean)
        .join(' · ')
      break
    }
    case 'list_files': {
      const items = list('files') ?? content.items
      description = [countLabel(items?.length, 'file'), names(items, 'file_name')]
        .filter(Boolean)
        .join(' · ')
      break
    }
    case 'list_sections': {
      const items = list('sections') ?? content.items
      description = [
        countLabel(items?.length, 'section'),
        input.fields.get_content ? 'Content and metadata' : 'Metadata only',
        Number(input.fields.after_section_index) > 0
          ? `After section ${input.fields.after_section_index}`
          : ''
      ]
        .filter(Boolean)
        .join(' · ')
      break
    }
    case 'retrieval': {
      const sources = details.sources
      const refs =
        content.retrieval?.sections ??
        (sources === undefined
          ? undefined
          : records(Array.isArray(sources) ? sources : Object.values(record(sources)).flat()))
      const sections =
        refs &&
        new Set(
          refs.map((ref) => JSON.stringify([ref.knowledge_name, ref.file_name, ref.section_id]))
        )
      const files =
        refs && new Set(refs.map((ref) => JSON.stringify([ref.knowledge_name, ref.file_name])))
      const method = String(input.fields.retrieval_mode ?? 'Selected').replaceAll('_', ' ')
      description = `${countLabel(sections?.size, 'section')} across ${countLabel(files?.size, 'file')} · ${method.charAt(0).toUpperCase() + method.slice(1)} retrieval`
      break
    }
    case 'reconstruction': {
      const files = list('files') ?? content.files
      const sections = new Set(
        records(input.fields.sections).map((ref) =>
          JSON.stringify([ref.knowledge_name, ref.file_name, ref.section_id])
        )
      )
      description = `${countLabel(files?.length, 'source file')} · ${countLabel(sections.size, 'selected section')}`
      break
    }
  }
  return {
    title: resultExcerpt(activityResultTitle(input, activity, run?.result), 150),
    description: resultExcerpt(description, 150)
  }
}
