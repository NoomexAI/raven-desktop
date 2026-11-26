import { useCallback, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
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
  insertActivityComment,
  activityEditorBoundary,
  activityCommentsAllowed,
  removeActivityTool,
  type ActivityCommand,
  type ActivityEditorBlock,
  type ActivityEditorCursor
} from '../workspace/activity-editor'
import { ActivityCommandMenu } from './ActivityCommandMenu'
import {
  ActivityCommentEditor,
  ActivityCommentHeading,
  ActivitySpacer
} from './ActivityAnnotations'
import { ActivityCommentActions, type ActivityCommentTarget } from './ActivityCommentActions'
import { changeActivityComment, type ActivityCommentLocation } from '../workspace/activity-comments'
import { ActivityDraftCard, ActivityHistoryCard } from './ActivityCard'
import { ActivityNotebookHeader } from './ActivityNotebookHeader'
import { ActivityViewToolbar } from './ActivityViewToolbar'
import { formatResourceDate } from './resourceDate'
import {
  ActivityExpansionContext,
  ActivityHeaderExpansionContext
} from '../workspace/activity-view'
import { useActivityNotebookState } from '../workspace/useActivityNotebookState'
import {
  activityNotebookRows,
  notebookRowHidden,
  notebookTimelineConnections
} from '../workspace/activity-notebook-rows'
import { useActivityCommentGroups } from '../workspace/useActivityCommentGroups'
import './activity-notebook.css'
import type { ConversationAccessState } from '../../../shared/conversation-access'
import { ConversationAccessNotice } from './ConversationAccessNotice'
import type { AgentRun } from '../../../shared/agent'
import { useAgentHistory } from '../backend/useAgentHistory'
import { activityTimeline } from '../workspace/activity-timeline'
import { firstPendingActivity, latestActivityRuns } from '../workspace/activity-order'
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

function TimelineMarker({ timestamp }: { timestamp?: string }): React.JSX.Element {
  const label = timestamp ? formatResourceDate(timestamp) : 'Not run yet'
  return (
    <span
      className="activity-editor__timeline-marker"
      role="img"
      aria-label={label}
      data-tooltip={label}
      tabIndex={0}
    />
  )
}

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
  const [removedIds, setRemovedIds] = useState(() => new Set<string>())
  const [lockedId, setLockedId] = useState<string>()
  const [editorCursor, setEditorCursor] = useState<ActivityEditorCursor>()
  const [commentTarget, setCommentTarget] = useState<ActivityCommentTarget>()
  const [editingComment, setEditingComment] = useState<{
    location: ActivityCommentLocation
    text: string
  }>()
  const allRuns = latestActivityRuns(
    runs.filter((run) => run.conversationId === conversation.conversation_id)
  )
  const ownAgentRuns = agentRuns.filter(
    (run) => run.conversationId === conversation.conversation_id
  )
  const {
    blocks,
    setBlocks,
    compactView,
    setCompactView,
    expansion,
    setExpansion,
    headerExpansion,
    setHeaderExpansion,
    ready,
    loadError,
    saveError,
    retryLoad,
    retrySave
  } = useActivityNotebookState(conversation.conversation_id, allRuns, ownAgentRuns)
  const commentGroups = useActivityCommentGroups(expansion)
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
  function expandAll(expanded: boolean): void {
    setLockedId(undefined)
    setExpansion((previous) => ({ expanded, revision: (previous?.revision ?? 0) + 1 }))
    expandHeaders(expanded)
  }
  function expandHeaders(expanded: boolean): void {
    setLockedId(undefined)
    setHeaderExpansion((previous) => ({ expanded, revision: (previous?.revision ?? 0) + 1 }))
  }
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
    const group = rows.find((row) => row.kind === 'editor')?.groupId
    if (group) commentGroups.setExpanded(group, true)
    setBlocks((previous) => insertActivityTool(previous, textId, command, input, id, after))
    setEditorCursor(undefined)
    focusTool(id)
  }
  function insert(input: ActivityInput): void {
    const last = blocks.at(-1)
    if (last?.type === 'text')
      insertAt(last.id, { query: '', start: last.text.length, end: last.text.length }, input)
  }
  const byCard = new Map(allRuns.map((run) => [run.cardId, run]))
  const recorded = history.items.filter((activity) => !removedIds.has(activity.activity_id))
  const cards = activityTimeline(recorded, ownRuns, agentHistory.turns, ownAgentRuns)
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
  const rows = activityNotebookRows(
    blocks,
    cards,
    allRuns,
    visibleIds,
    visibleDraftIds,
    searching,
    editorCursor
  )
  const timelineConnections = notebookTimelineConnections(rows, commentGroups.isExpanded)
  const nextActivityId = firstPendingActivity(rows)
  async function runCard(id: string, input: ActivityInput): Promise<void> {
    if (id !== nextActivityId) throw new Error('Run or remove the earlier activity first.')
    if (busy || !connected)
      throw new Error('Wait until this conversation is ready to run activities.')
    await window.api.runActivity(conversation.conversation_id, id, input)
  }
  function moveEditor(offset: number): void {
    const last = blocks.at(-1)
    if (last?.type !== 'text') return
    setEditorCursor((previous) => ({
      blockId: last.id,
      offset,
      revision: (previous?.revision ?? 0) + 1
    }))
  }
  function openCommentMenu(
    event: MouseEvent<HTMLElement>,
    location: ActivityCommentLocation,
    text: string
  ): void {
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    setCommentTarget({
      location,
      text,
      x: event.clientX || rect.left,
      y: event.clientY || rect.bottom
    })
  }
  function changeComment(content: string | null): void {
    if (!commentTarget) return
    setLockedId(undefined)
    setEditorCursor(undefined)
    setBlocks((previous) => changeActivityComment(previous, commentTarget.location, content))
  }
  function renderCommentEditor(location: ActivityCommentLocation): React.JSX.Element | null {
    if (
      !editingComment ||
      editingComment.location.blockId !== location.blockId ||
      editingComment.location.offset !== location.offset
    )
      return null
    return (
      <ActivityCommentEditor
        key={`comment-edit:${location.blockId}:${location.offset}`}
        text={editingComment.text}
        onSave={(text) => {
          setBlocks((previous) => changeActivityComment(previous, location, text))
          setEditorCursor(undefined)
          setEditingComment(undefined)
        }}
        onCancel={() => setEditingComment(undefined)}
      />
    )
  }
  function renderText(
    block: Extract<ActivityEditorBlock, { type: 'text' }>,
    prefix: string,
    suffix: string,
    commentScoped: boolean,
    inputGuide: boolean,
    commentAllowed: boolean,
    initialNeedsBreak: boolean
  ): React.JSX.Element | null {
    if (scopeBlocked) return null
    const commentEditor = renderCommentEditor({ blockId: block.id, offset: prefix.length })
    if (commentEditor) return commentEditor
    return (
      <ActivityCommandMenu
        key={block.id}
        value={block.text}
        trailing
        commentScoped={commentScoped}
        inputGuide={inputGuide}
        commentAllowed={commentAllowed}
        hasPreviousLines={Boolean(prefix)}
        hasFollowingLines={Boolean(suffix)}
        caretRequest={
          editorCursor?.blockId === block.id
            ? {
                position: Math.max(
                  0,
                  Math.min(editorCursor.offset - prefix.length, block.text.length)
                ),
                revision: editorCursor.revision
              }
            : undefined
        }
        autoFocus={blocks[0]?.id === block.id && cards.length === 0}
        onContextMenu={
          block.text.startsWith('#')
            ? (event) =>
                openCommentMenu(event, { blockId: block.id, offset: prefix.length }, block.text)
            : undefined
        }
        onChange={(text, caret) => {
          setBlocks((previous) =>
            previous.map((item) =>
              item.id === block.id && item.type === 'text'
                ? { ...item, text: prefix + text + suffix }
                : item
            )
          )
          moveEditor(prefix.length + caret)
        }}
        onComment={(command) => {
          if (!commentAllowed || commentScoped) return
          const location = {
            ...command,
            start: prefix.length + command.start,
            end: prefix.length + command.end
          }
          setBlocks((previous) => insertActivityComment(previous, block.id, location))
          moveEditor(location.start + 2)
        }}
        onBoundaryKey={(key, caret) => {
          const current = blocks.at(-1)
          if (current?.type !== 'text') return
          const next = activityEditorBoundary(current.text, prefix.length + caret, key)
          if (!next) return
          if (
            next.text !== current.text &&
            !activityCommentsAllowed(next.text, false, initialNeedsBreak)
          )
            return
          setBlocks((previous) =>
            previous.map((item) =>
              item.id === block.id && item.type === 'text' ? { ...item, text: next.text } : item
            )
          )
          moveEditor(next.offset)
        }}
        onInsert={(kind, command) =>
          insertAt(
            block.id,
            {
              ...command,
              start: prefix.length + command.start,
              end: prefix.length + command.end
            },
            toolInput(kind)
          )
        }
      />
    )
  }
  async function remove(activity?: ActivityRecord, run?: ActivityRun): Promise<void> {
    const id = activity?.activity_id ?? run?.activityId
    try {
      await window.api.removeActivity(conversation.conversation_id, id, run?.id)
      if (id) setRemovedIds((previous) => new Set(previous).add(id))
      setBlocks((previous) =>
        removeActivityTool(removeActivityTool(previous, run?.cardId ?? ''), id ?? '')
      )
      history.refresh()
    } catch (error) {
      history.refresh()
      throw error
    }
  }
  if (!ready)
    return (
      <div className="activity-notebook">
        <p role={loadError ? 'alert' : 'status'}>{loadError || 'Loading activity editor…'}</p>
        {loadError && (
          <button type="button" onClick={retryLoad}>
            Retry loading editor
          </button>
        )}
      </div>
    )
  return (
    <ActivityHeaderExpansionContext.Provider value={headerExpansion}>
      <div
        className="activity-notebook"
        ref={notebook}
        data-tool-locked={Boolean(activeLock)}
        data-compact={compactView}
      >
        <ActivityNotebookHeader
          conversation={conversation}
          search={search}
          onSearchChange={updateSearch}
          agentBusy={agentBusy}
        >
          <ActivityViewToolbar
            compact={compactView}
            onToggleCompact={() => setCompactView((value) => !value)}
            allExpanded={expansion?.expanded ?? false}
            onToggleAll={() => expandAll(!expansion?.expanded)}
            headersExpanded={headerExpansion?.expanded ?? false}
            onToggleHeaders={() => expandHeaders(!headerExpansion?.expanded)}
          />
        </ActivityNotebookHeader>
        {saveError && (
          <p role="alert">
            Could not save the editor layout: {saveError}{' '}
            <button type="button" onClick={retrySave}>
              Retry saving
            </button>
          </p>
        )}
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
              {rows.map((row) => {
                if (row.kind === 'comment') {
                  const commentEditor = renderCommentEditor(row.location)
                  if (commentEditor) return commentEditor
                  return (
                    <ActivityCommentHeading
                      key={row.id}
                      text={row.text}
                      hidden={row.hidden}
                      expanded={commentGroups.isExpanded(row.id)}
                      onToggle={() => {
                        setLockedId(undefined)
                        commentGroups.setExpanded(row.id, !commentGroups.isExpanded(row.id))
                      }}
                      onEdit={() => setEditingComment({ location: row.location, text: row.text })}
                      onContextMenu={(event) => openCommentMenu(event, row.location, row.text)}
                    />
                  )
                }
                if (row.kind === 'editor')
                  return renderText(
                    row.block,
                    row.prefix,
                    row.suffix,
                    Boolean(row.groupId),
                    row.inputGuide,
                    row.commentAllowed,
                    row.initialNeedsBreak
                  )
                const hidden = notebookRowHidden(row, commentGroups.isExpanded)
                if (row.kind === 'spacer')
                  return (
                    <ActivitySpacer
                      key={row.id}
                      lines={row.lines}
                      hidden={hidden}
                      text={row.text}
                      onActivate={
                        row.editorOffset === undefined
                          ? undefined
                          : () => moveEditor(row.editorOffset!)
                      }
                      lastInput={row.lastInput}
                      commentScoped={Boolean(row.groupId)}
                      inputGuide={row.inputGuide}
                    />
                  )
                const entry = row.kind === 'activity' ? row.entry : undefined
                const activity = entry?.kind === 'activity' ? entry : undefined
                return (
                  <div
                    className="activity-editor__tool"
                    key={row.id}
                    id={
                      row.kind === 'draft' ? `activity-draft-${row.id}` : `activity-row-${row.id}`
                    }
                    data-activity-tool={row.id}
                    data-timeline-connect={timelineConnections.has(row.id)}
                    data-locked={lockedId === row.id}
                    hidden={hidden}
                  >
                    <TimelineMarker
                      timestamp={
                        entry?.kind === 'agent'
                          ? (entry.turn?.committed_at ?? entry.run?.startedAt)
                          : (entry?.activity?.recorded_at ?? entry?.run?.startedAt)
                      }
                    />
                    <ActivityExpansionContext.Provider value={!row.hidden ? expansion : undefined}>
                      {row.kind === 'draft' ? (
                        <ActivityDraftCard
                          hideRemove={deletionLocked}
                          id={row.id}
                          initial={row.block.input}
                          connected={connected}
                          busy={busy}
                          runBlocked={row.id !== nextActivityId}
                          onRun={runCard}
                          onRemove={() =>
                            setBlocks((previous) => removeActivityTool(previous, row.id))
                          }
                          locked={lockedId === row.id}
                          onToggleLock={() => toggleLock(row.id)}
                        />
                      ) : row.entry.kind === 'agent' ? (
                        <AgentTurnCard
                          conversationId={conversation.conversation_id}
                          turn={row.entry.turn}
                          run={row.entry.run}
                          connected={connected}
                        />
                      ) : (
                        <ActivityHistoryCard
                          readOnly={scopeBlocked || deletionLocked}
                          activity={row.entry.activity}
                          run={row.entry.run}
                          connected={connected}
                          busy={busy}
                          retryBlocked={row.id !== nextActivityId}
                          onRetry={(input) => runCard(row.id, input)}
                          onInsert={insert}
                          onRemove={() => remove(activity?.activity, activity?.run)}
                          locked={lockedId === row.id}
                          onToggleLock={() => toggleLock(row.id)}
                        />
                      )}
                    </ActivityExpansionContext.Provider>
                  </div>
                )
              })}
            </div>
          </SearchHighlightContext.Provider>
        </SearchHighlightFieldContext.Provider>
        {commentTarget && (
          <ActivityCommentActions
            key={`${commentTarget.location.blockId}:${commentTarget.location.offset}`}
            target={commentTarget}
            onEdit={() => setEditingComment(commentTarget)}
            onDelete={() => changeComment(null)}
            onClose={() => setCommentTarget(undefined)}
          />
        )}
      </div>
    </ActivityHeaderExpansionContext.Provider>
  )
}
