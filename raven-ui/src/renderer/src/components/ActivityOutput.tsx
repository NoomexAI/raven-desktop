import { useEffect, useState } from 'react'
import type { ActivityInput, ActivityRecord, ActivityRun } from '../../../shared/activities'
import {
  activityInputFromRecord,
  liveActivityContent,
  restoreActivityContent,
  type ActivityContent
} from '../workspace/activity-content'
import { errorMessage } from '../backend/errorMessage'
import { RetrievalResults } from './RetrievalResults'
import { ReconstructedSources } from './ReconstructedSources'

function valueText(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return value.map(valueText).join('\n') || 'None'
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${valueText(value)}`)
      .join('\n')
  return String(value)
}
export function ActivityOutput({
  activity,
  run,
  connected,
  busy,
  onInsert
}: {
  activity?: ActivityRecord
  run?: ActivityRun
  connected: boolean
  busy: boolean
  onInsert: (input: ActivityInput) => void
}): React.JSX.Element | null {
  const [restored, setRestored] = useState<ActivityContent>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)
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
          disabled={!connected || loading}
          onClick={() => {
            setLoading(true)
            setRevision((value) => value + 1)
          }}
        >
          {loading ? 'Loading…' : 'Load result'}
        </button>
        {error && <p role="alert">{error}</p>}
        <details>
          <summary>Saved references</summary>
          <dl className="activity-details">
            {Object.entries(activity.details).map(([key, value]) => (
              <div key={key}>
                <dt>{key.replaceAll('_', ' ')}</dt>
                <dd>{valueText(value)}</dd>
              </div>
            ))}
          </dl>
        </details>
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
          result={content.retrieval}
          busy={busy}
          connected={connected}
          onReconstruct={(sections) => onInsert({ kind: 'reconstruction', fields: { sections } })}
        />
      )}
      {content.files && <ReconstructedSources files={content.files} />}
      {content.items?.length === 0 && <p className="activity-muted">No results.</p>}
      {content.items && (
        <div className="activity-output__items">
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
              <details
                className="activity-output__item"
                key={String(
                  item.section_id ?? item.file_id ?? item.safe_name ?? item.name ?? index
                )}
              >
                <summary>
                  <span>{title}</span>
                </summary>
                <dl className="activity-details">
                  {Object.entries(item)
                    .filter(([key]) => key !== 'raw_content')
                    .map(([key, value]) => (
                      <div key={key}>
                        <dt>{key.replaceAll('_', ' ')}</dt>
                        <dd>{valueText(value)}</dd>
                      </div>
                    ))}
                </dl>
                {typeof item.raw_content === 'string' && (
                  <section className="activity-output__content" aria-label="Section content">
                    <h4>Content</h4>
                    <div className="activity-output__text">
                      {item.raw_content || 'No stored content.'}
                    </div>
                  </section>
                )}
                {(kind === 'list_knowledges' || kind === 'list_files') && (
                  <div className="activity-card__actions">
                    {kind === 'list_knowledges' && (
                      <button
                        type="button"
                        onClick={() =>
                          onInsert({ kind: 'list_files', fields: { knowledge_name: knowledge } })
                        }
                      >
                        List files
                      </button>
                    )}
                    {kind === 'list_files' && item.file_id !== undefined && (
                      <button
                        type="button"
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
                        List sections
                      </button>
                    )}
                  </div>
                )}
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
