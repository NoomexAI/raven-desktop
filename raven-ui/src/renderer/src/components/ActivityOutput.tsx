import { useEffect, useState } from 'react'
import {
  type ActivityInput,
  type ActivityRecord,
  type ActivityRun
} from '../../../shared/activities'
import {
  activityInputFromRecord,
  liveActivityContent,
  restoreActivityContent,
  type ActivityContent
} from '../workspace/activity-content'
import { errorMessage } from '../backend/errorMessage'
import { RetrievalResults } from './RetrievalResults'
import { ReconstructedSources } from './ReconstructedSources'
import { ActivityResultDisclosure } from './ActivityResultDisclosure'
import { MetadataContent } from './ResultContent'
import { ResultPanel } from './ResultPanel'
import { ActivityIcon } from './ActivityIcon'
import { ResultTree } from './ResultTree'

type Props = {
  activity?: ActivityRecord
  run?: ActivityRun
  connected: boolean
  busy: boolean
  onInsert: (input: ActivityInput) => void
}
export function ActivityOutput(props: Props): React.JSX.Element | null {
  const kind = props.run?.input.kind ?? props.activity?.kind
  if (!kind) return null
  return (
    <ResultPanel embedded>
      <ActivityOutputBody {...props} />
    </ResultPanel>
  )
}

function ActivityOutputBody({
  activity,
  run,
  connected,
  busy,
  onInsert
}: Props): React.JSX.Element | null {
  const [restored, setRestored] = useState<ActivityContent>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(
    activity?.kind === 'list_knowledges' || activity?.kind === 'list_files' ? 1 : 0
  )
  const hasLive = run && (run.result !== undefined || run.files !== undefined)
  useEffect(() => {
    if (!activity || hasLive || !connected || revision === 0) return
    const controller = new AbortController()
    void restoreActivityContent(window.api, activity, controller.signal).then(
      (content) => {
        if (!controller.signal.aborted) {
          setRestored(content)
          setError('')
          setLoading(false)
        }
      },
      (failure) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(failure))
          setLoading(false)
        }
      }
    )
    return () => controller.abort()
  }, [activity, hasLive, connected, revision])
  let content: ActivityContent | undefined = restored
  let liveError = ''
  if (hasLive) {
    try {
      content = liveActivityContent(run)
    } catch (failure) {
      liveError = errorMessage(failure)
    }
  }
  if (!content && activity)
    return (
      <div className="activity-card__restore">
        <p className="activity-muted">
          Recorded references are saved. Load the available source data to inspect this result.
        </p>
        <button
          type="button"
          disabled={!connected || loading || (revision > 0 && !error)}
          onClick={() => {
            setLoading(true)
            setRevision((value) => value + 1)
          }}
        >
          {loading || (revision > 0 && connected && !error) ? 'Loading…' : 'Load result'}
        </button>
        {error && <p role="alert">{error}</p>}
        <ActivityResultDisclosure
          title="Saved references"
          kind="references"
          viewer={{
            kind: 'metadata',
            title: 'Saved references',
            key: JSON.stringify([activity.activity_id, 'saved-references']),
            item: activity.details
          }}
        >
          <MetadataContent item={activity.details} />
        </ActivityResultDisclosure>
      </div>
    )
  if (liveError) return <p role="alert">{liveError}</p>
  if (!content) return null
  return (
    <div className="activity-output">
      {content.warnings && content.warnings.length > 0 && (
        <details>
          <summary>Unavailable sources ({content.warnings.length})</summary>
          {content.warnings.map((warning) => (
            <p key={warning} role="alert">
              {warning}
            </p>
          ))}
        </details>
      )}
      {content.retrieval && (
        <RetrievalResults
          sourceKey={activity?.activity_id ?? run?.id}
          result={content.retrieval}
          busy={busy}
          connected={connected}
          onReconstruct={(sections) => onInsert({ kind: 'reconstruction', fields: { sections } })}
        />
      )}
      {content.files && (
        <ReconstructedSources files={content.files} sourceKey={activity?.activity_id ?? run?.id} />
      )}
      {content.items?.length === 0 && <p className="activity-muted">No results.</p>}
      {content.items && (
        <div className="activity-output__items">
          <ResultTree>
            {content.items.map((item, index) => {
              const kind = run?.input.kind ?? activity?.kind
              const title = item.section_id
                ? `Section ${item.section_index ?? item.section_id}`
                : String(item.file_name ?? item.safe_name ?? item.name ?? `Result ${index + 1}`)
              const sourceInput =
                run?.input ?? (activity ? activityInputFromRecord(activity) : undefined)
              const knowledge = String(
                item.knowledge_name ??
                  sourceInput?.fields.knowledge_name ??
                  item.safe_name ??
                  item.name ??
                  ''
              )
              return (
                <ActivityResultDisclosure
                  viewer={{
                    kind: 'metadata',
                    title,
                    item,
                    key: JSON.stringify([
                      activity?.activity_id ?? run?.id,
                      kind,
                      knowledge,
                      item.section_id ?? item.file_id ?? item.name ?? index
                    ])
                  }}
                  kind={kind ?? 'list_sections'}
                  title={title}
                  key={String(
                    item.section_id ?? item.file_id ?? item.safe_name ?? item.name ?? index
                  )}
                >
                  <MetadataContent item={item} title={title} />
                  {(kind === 'list_knowledges' || kind === 'list_files') && (
                    <div className="activity-card__actions">
                      {kind === 'list_knowledges' && (
                        <button
                          type="button"
                          disabled={busy || !connected}
                          onClick={() =>
                            onInsert({ kind: 'list_files', fields: { knowledge_name: knowledge } })
                          }
                        >
                          <ActivityIcon kind="list_files" /> List files
                        </button>
                      )}
                      {kind === 'list_files' && item.file_id !== undefined && (
                        <button
                          type="button"
                          disabled={busy || !connected}
                          onClick={() =>
                            onInsert({
                              kind: 'list_sections',
                              fields: {
                                knowledge_name: knowledge,
                                file_id: item.file_id,
                                limit: 20,
                                after_section_index: 0,
                                get_content: true
                              }
                            })
                          }
                        >
                          <ActivityIcon kind="list_sections" /> List sections
                        </button>
                      )}
                    </div>
                  )}
                </ActivityResultDisclosure>
              )
            })}
          </ResultTree>
        </div>
      )}
    </div>
  )
}
