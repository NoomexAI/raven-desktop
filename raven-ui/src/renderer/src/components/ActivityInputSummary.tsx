import type { ActivityInput, ActivityRecord } from '../../../shared/activities'
import { record } from '../workspace/activity-content'
import { ActivityIcon } from './ActivityIcon'
import { SearchHighlight } from './SearchHighlight'

export function ActivityInputSummary({
  input,
  activity
}: {
  input: ActivityInput
  activity?: ActivityRecord
}): React.JSX.Element | null {
  const knowledge = input.fields.knowledge_name
  const file = record(activity?.details.file).file_name ?? input.fields.file_id
  if (!knowledge && input.kind !== 'retrieval') return null
  return (
    <div className="activity-card__context">
      <span className="activity-card__context-label">
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <path d="M3 3h7l7 7-7 7-7-7zM6 6h.01" />
        </svg>
        {knowledge ? 'Scope' : 'Method'}
      </span>
      <span className="activity-card__chip">
        <SearchHighlight
          text={
            knowledge
              ? String(knowledge)
              : String(input.fields.retrieval_mode ?? 'embedded').replaceAll('_', ' ')
          }
        />
      </span>
      {Boolean(file) && (
        <span className="activity-card__chip activity-card__chip--file">
          <ActivityIcon kind="list_files" />
          <SearchHighlight text={String(file)} />
        </span>
      )}
    </div>
  )
}
