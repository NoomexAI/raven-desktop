import { useCallback, useRef, useState } from 'react'
import type { Conversation } from '../../../shared/backend'
import { taskIsActive } from '../../../shared/backend'
import type {
  ActivityInput,
  ActivityKind,
  ActivityRecord,
  ActivityRun
} from '../../../shared/activities'
import { useActivityHistory } from '../backend/useActivityHistory'
import { useActivityScrollLock } from '../backend/useActivityScrollLock'
import {
  insertActivityTool,
  removeActivityTool,
  type ActivityCommand,
  type ActivityEditorBlock
} from '../workspace/activity-editor'
import { ActivityCommandMenu } from './ActivityCommandMenu'
import { ActivityDraftCard, ActivityHistoryCard } from './ActivityCard'
import { ActivityScopeView } from './ActivityScopeView'
import './activity-notebook.css'
import type { ConversationAccessState } from '../../../shared/conversation-access'
import { ConversationAccessNotice } from './ConversationAccessNotice'

function toolInput(kind: ActivityKind): ActivityInput {
  return {
    kind,
    fields:
      kind === 'retrieval'
        ? { retrieval_mode: 'embedded', query: '' }
        : kind === 'list_sections'
          ? { limit: 20, after_section_index: 0, get_content: false }
          : {}
  }
}

export function ActivityNotebook({
  conversation,
  connected,
  runs,
  agentRevision = '',
  agentBusy = false,
  access
}: {
  conversation: Conversation
  connected: boolean
  runs: ActivityRun[]
  agentRevision?: string
  agentBusy?: boolean
  access?: ConversationAccessState
}): React.JSX.Element {
  const [blocks, setBlocks] = useState<ActivityEditorBlock[]>(() => [
    { id: crypto.randomUUID(), type: 'text', text: '' }
  ])
  const [removedIds, setRemovedIds] = useState(() => new Set<string>())
  const [lockedId, setLockedId] = useState<string>()
  const notebook = useRef<HTMLDivElement>(null)
  const releaseLock = useCallback(() => setLockedId(undefined), [])
  useActivityScrollLock(notebook, lockedId, releaseLock)
  function toggleLock(id: string): void {
    setLockedId((previous) => (previous === id ? undefined : id))
  }
  const allRuns = runs.filter((run) => run.conversationId === conversation.conversation_id)
  const ownRuns = allRuns.filter((run) => !run.removed)
  const revision = ownRuns.map((run) => run.activityId ?? '').join(',') + agentRevision
  const history = useActivityHistory(conversation.conversation_id, connected, revision)
  const deletionLocked = agentBusy || history.loading || Boolean(history.error)
  const scopeBlocked = access?.access?.readOnly === true || (connected && !access?.access)
  const busy = scopeBlocked || agentBusy || ownRuns.some(taskIsActive)
  function focusTool(id: string): void {
    requestAnimationFrame(() => {
      const card = document.getElementById(`activity-draft-${id}`)
      card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      const field =
        card?.querySelector<HTMLElement>(
          'input:not([type="hidden"]), textarea, .model-select__trigger'
        ) ?? card?.querySelector<HTMLElement>('.activity-card__run')
      field?.focus({ preventScroll: true })
    })
  }
  function insertAt(textId: string, command: ActivityCommand, input: ActivityInput): void {
    if (scopeBlocked) return
    const id = crypto.randomUUID()
    const after = crypto.randomUUID()
    setBlocks((previous) => insertActivityTool(previous, textId, command, input, id, after))
    focusTool(id)
  }
  function insert(input: ActivityInput): void {
    const last = blocks.at(-1)
    if (last?.type === 'text')
      insertAt(last.id, { query: '', start: last.text.length, end: last.text.length }, input)
  }
  const byActivity = new Map(
    ownRuns.filter((run) => run.activityId).map((run) => [run.activityId!, run])
  )
  const byOperation = new Map(
    ownRuns.filter((run) => run.operationId).map((run) => [run.operationId!, run])
  )
  const byCard = new Map(allRuns.map((run) => [run.cardId, run]))
  const recorded = history.items.filter((activity) => !removedIds.has(activity.activity_id))
  const savedIds = new Set(history.items.map((item) => item.activity_id))
  const savedOperations = new Set(history.items.map((item) => item.operation_id))
  const localIds = new Set(blocks.filter((block) => block.type === 'tool').map((block) => block.id))
  const recordsById = new Map(history.items.map((activity) => [activity.activity_id, activity]))
  const recordsByOperation = new Map(
    history.items.map((activity) => [activity.operation_id, activity])
  )
  const cards: { id: string; activity?: ActivityRecord; run?: ActivityRun }[] = [
    ...recorded.flatMap((activity) => {
      const run = byActivity.get(activity.activity_id) ?? byOperation.get(activity.operation_id)
      return run && localIds.has(run.cardId)
        ? []
        : [{ id: run?.id ?? activity.activity_id, activity, run }]
    }),
    ...ownRuns
      .filter(
        (run) =>
          !localIds.has(run.cardId) &&
          !(run.activityId && savedIds.has(run.activityId)) &&
          !(run.operationId && savedOperations.has(run.operationId))
      )
      .map((run) => ({ id: run.id, run }))
  ]
  async function remove(activity?: ActivityRecord, run?: ActivityRun): Promise<void> {
    const id = activity?.activity_id ?? run?.activityId
    try {
      await window.api.removeActivity(conversation.conversation_id, id, run?.id)
      if (id) setRemovedIds((previous) => new Set(previous).add(id))
      if (run) setBlocks((previous) => removeActivityTool(previous, run.cardId))
      history.refresh()
    } catch (error) {
      history.refresh()
      throw error
    }
  }
  return (
    <div className="activity-notebook" ref={notebook} data-tool-locked={Boolean(lockedId)}>
      <header className="activity-notebook__header">
        <h2>{conversation.title || 'Untitled conversation'}</h2>
        <ActivityScopeView scope={conversation.scope} />
      </header>
      <ConversationAccessNotice state={access} connected={connected} />
      {history.error && (
        <p role="alert">
          {history.error}{' '}
          <button type="button" className="activity-text-button" onClick={history.refresh}>
            Retry
          </button>
        </p>
      )}
      <div
        className="activity-notebook__editor"
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return
          const field =
            event.currentTarget.querySelectorAll<HTMLTextAreaElement>('.activity-editor__text')
          const last = field[field.length - 1]
          last?.focus()
          last?.setSelectionRange(last.value.length, last.value.length)
        }}
      >
        {cards.map(({ id, activity, run }) => (
          <div
            className="activity-editor__tool"
            key={id}
            data-activity-tool={id}
            data-locked={lockedId === id}
          >
            <ActivityHistoryCard
              readOnly={scopeBlocked || deletionLocked}
              activity={activity}
              run={run}
              connected={connected}
              busy={busy}
              onInsert={insert}
              onRemove={() => remove(activity, run)}
              locked={lockedId === id}
              onToggleLock={() => toggleLock(id)}
            />
          </div>
        ))}
        {blocks.map((block, index) => {
          if (block.type === 'text' && scopeBlocked) return null
          if (block.type === 'text')
            return (
              <ActivityCommandMenu
                key={block.id}
                value={block.text}
                trailing={index === blocks.length - 1}
                autoFocus={index === 0 && cards.length === 0}
                onChange={(text) =>
                  setBlocks((previous) =>
                    previous.map((item) =>
                      item.id === block.id && item.type === 'text' ? { ...item, text } : item
                    )
                  )
                }
                onInsert={(kind, command) => insertAt(block.id, command, toolInput(kind))}
              />
            )
          const run = byCard.get(block.id)
          if (run?.removed) return null
          const activity = run?.activityId
            ? recordsById.get(run.activityId)
            : run?.operationId
              ? recordsByOperation.get(run.operationId)
              : undefined
          return (
            <div
              className="activity-editor__tool"
              key={block.id}
              id={`activity-draft-${block.id}`}
              data-activity-tool={block.id}
              data-locked={lockedId === block.id}
            >
              {run ? (
                <ActivityHistoryCard
                  readOnly={scopeBlocked || deletionLocked}
                  activity={activity}
                  run={run}
                  connected={connected}
                  busy={busy}
                  onInsert={insert}
                  onRemove={() => remove(activity, run)}
                  locked={lockedId === block.id}
                  onToggleLock={() => toggleLock(block.id)}
                />
              ) : (
                <ActivityDraftCard
                  hideRemove={deletionLocked}
                  id={block.id}
                  initial={block.input}
                  connected={connected}
                  busy={busy}
                  onRun={(id, input) =>
                    window.api.runActivity(conversation.conversation_id, id, input)
                  }
                  onRemove={() => setBlocks((previous) => removeActivityTool(previous, block.id))}
                  locked={lockedId === block.id}
                  onToggleLock={() => toggleLock(block.id)}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
