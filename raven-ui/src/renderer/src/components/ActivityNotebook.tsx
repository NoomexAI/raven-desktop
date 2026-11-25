import { Fragment, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  activityTextAnchors,
  removeActivityTool,
  type ActivityCommand,
  type ActivityEditorBlock
} from '../workspace/activity-editor'
import { ActivityCommandMenu } from './ActivityCommandMenu'
import { ActivityDraftCard, ActivityHistoryCard } from './ActivityCard'
import { ActivityNotebookHeader } from './ActivityNotebookHeader'
import './activity-notebook.css'
import type { ConversationAccessState } from '../../../shared/conversation-access'
import { ConversationAccessNotice } from './ConversationAccessNotice'
import type { AgentRun } from '../../../shared/agent'
import { useAgentHistory } from '../backend/useAgentHistory'
import { activityTimeline } from '../workspace/activity-timeline'
import { AgentTurnCard } from './agent-chain/AgentTurnCard'
import {
  SearchHighlightContext,
  SearchHighlightFieldContext
} from '../workspace/search-highlight-context'
import {
  activityMatchesSearch,
  activityDraftMatchesSearch,
  type ActivitySearch
} from '../workspace/activity-search'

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
  agentRuns = [],
  access
}: {
  conversation: Conversation
  connected: boolean
  runs: ActivityRun[]
  agentRevision?: string
  agentBusy?: boolean
  agentRuns?: AgentRun[]
  access?: ConversationAccessState
}): React.JSX.Element {
  const [blocks, setBlocks] = useState<ActivityEditorBlock[]>(() => [
    { id: crypto.randomUUID(), type: 'text', text: '' }
  ])
  const [removedIds, setRemovedIds] = useState(() => new Set<string>())
  const [lockedId, setLockedId] = useState<string>()
  const [search, setSearch] = useState<ActivitySearch>({ query: '', kind: 'all', field: 'all' })
  const searchTerms = useMemo(
    () => search.query.trim().split(/\s+/).filter(Boolean),
    [search.query]
  )
  const notebook = useRef<HTMLDivElement>(null)
  const releaseLock = useCallback(() => setLockedId(undefined), [])
  function toggleLock(id: string): void {
    setLockedId((previous) => (previous === id ? undefined : id))
  }
  const allRuns = runs.filter((run) => run.conversationId === conversation.conversation_id)
  const ownRuns = allRuns.filter((run) => !run.removed)
  const revision = ownRuns.map((run) => run.activityId ?? '').join(',') + agentRevision
  const history = useActivityHistory(conversation.conversation_id, connected, revision)
  const agentHistory = useAgentHistory(conversation.conversation_id, connected, agentRevision)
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
    updateSearch({ query: '', kind: 'all', field: 'all' })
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
  const byCard = new Map(allRuns.map((run) => [run.cardId, run]))
  const recorded = history.items.filter((activity) => !removedIds.has(activity.activity_id))
  const cards = activityTimeline(
    recorded,
    ownRuns,
    agentHistory.turns,
    agentRuns.filter((run) => run.conversationId === conversation.conversation_id)
  )
  const visibleIds = new Set(
    cards.filter((entry) => activityMatchesSearch(entry, search)).map((entry) => entry.id)
  )
  const visibleDraftIds = new Set(
    blocks.flatMap((block) =>
      block.type === 'tool' &&
      !byCard.has(block.id) &&
      activityDraftMatchesSearch(block.input, search)
        ? [block.id]
        : []
    )
  )
  const searching = Boolean(search.query.trim()) || search.kind !== 'all'
  const activeLock =
    lockedId && (visibleIds.has(lockedId) || visibleDraftIds.has(lockedId)) ? lockedId : undefined
  useActivityScrollLock(notebook, activeLock, releaseLock)
  useLayoutEffect(() => {
    const panel = notebook.current?.closest<HTMLElement>('.workspace-tabs__panel')
    if (panel) panel.scrollTop = 0
  }, [search.query, search.kind, search.field])
  function updateSearch(next: ActivitySearch): void {
    setLockedId(undefined)
    setSearch(next)
  }
  const textBeforeCard = activityTextAnchors(
    blocks,
    new Set(
      cards.flatMap((entry) => (entry.kind === 'activity' && entry.run ? [entry.run.cardId] : []))
    )
  )
  const anchoredText = new Set([...textBeforeCard.values()].map((block) => block.id))
  function renderText(
    block: Extract<ActivityEditorBlock, { type: 'text' }>,
    trailing = false
  ): React.JSX.Element | null {
    if (scopeBlocked) return null
    return (
      <ActivityCommandMenu
        key={block.id}
        value={block.text}
        trailing={trailing}
        autoFocus={blocks[0]?.id === block.id && cards.length === 0}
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
  }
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
    <div className="activity-notebook" ref={notebook} data-tool-locked={Boolean(activeLock)}>
      <ActivityNotebookHeader
        conversation={conversation}
        search={search}
        onSearchChange={updateSearch}
        agentBusy={agentBusy}
      />
      <ConversationAccessNotice state={access} connected={connected} />
      {history.error && (
        <p role="alert">
          {history.error}{' '}
          <button type="button" className="activity-text-button" onClick={history.refresh}>
            Retry
          </button>
        </p>
      )}
      {agentHistory.error && (
        <p role="alert">
          {agentHistory.error}{' '}
          <button type="button" className="activity-text-button" onClick={agentHistory.refresh}>
            Retry loading agent turns
          </button>
        </p>
      )}
      <SearchHighlightFieldContext.Provider value={search.field ?? 'all'}>
        <SearchHighlightContext.Provider value={searchTerms}>
          <div className="activity-notebook__editor">
            {searching && visibleIds.size === 0 && visibleDraftIds.size === 0 && (
              <p className="activity-muted" role="status">
                No matching activities or agent messages.
              </p>
            )}
            {cards.map((entry) => (
              <Fragment key={entry.id}>
                {entry.kind === 'activity' && entry.run && textBeforeCard.has(entry.run.cardId) && (
                  <div hidden={!visibleIds.has(entry.id)}>
                    {renderText(textBeforeCard.get(entry.run.cardId)!)}
                  </div>
                )}
                <div
                  className="activity-editor__tool"
                  key={entry.id}
                  data-activity-tool={entry.id}
                  data-locked={lockedId === entry.id}
                  hidden={!visibleIds.has(entry.id)}
                >
                  {entry.kind === 'agent' ? (
                    <AgentTurnCard
                      conversationId={conversation.conversation_id}
                      turn={entry.turn}
                      run={entry.run}
                      connected={connected}
                    />
                  ) : (
                    <ActivityHistoryCard
                      readOnly={scopeBlocked || deletionLocked}
                      activity={entry.activity}
                      run={entry.run}
                      connected={connected}
                      busy={busy}
                      onInsert={insert}
                      onRemove={() => remove(entry.activity, entry.run)}
                      locked={lockedId === entry.id}
                      onToggleLock={() => toggleLock(entry.id)}
                    />
                  )}
                </div>
              </Fragment>
            ))}
            {blocks.map((block, index) => {
              if (block.type === 'text')
                return anchoredText.has(block.id)
                  ? null
                  : renderText(block, index === blocks.length - 1)
              const run = byCard.get(block.id)
              if (run) return null
              return (
                <div
                  className="activity-editor__tool"
                  key={block.id}
                  id={`activity-draft-${block.id}`}
                  data-activity-tool={block.id}
                  data-locked={lockedId === block.id}
                  hidden={!visibleDraftIds.has(block.id)}
                >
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
                </div>
              )
            })}
          </div>
        </SearchHighlightContext.Provider>
      </SearchHighlightFieldContext.Provider>
    </div>
  )
}
