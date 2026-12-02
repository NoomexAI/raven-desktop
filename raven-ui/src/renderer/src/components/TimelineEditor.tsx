import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent
} from 'react'
import type { Conversation } from '../../../shared/backend'
import { taskIsActive } from '../../../shared/backend'
import type {
  ActivityInput,
  ActivityKind,
  ActivityRecord,
  ActivityRun
} from '../../../shared/activities'
import { useActivityHistory } from '../backend/useActivityHistory'
import { useTimelineScrollLock } from '../backend/useTimelineScrollLock'
import {
  insertTimelineTool,
  insertTimelineComment,
  timelineEditorBoundary,
  timelineCommentsAllowed,
  removeTimelineTool,
  type TimelineCommand,
  type TimelineEditorBlock,
  type TimelineEditorCursor
} from '../workspace/timeline-editor'
import { TimelineCommandMenu } from './TimelineCommandMenu'
import {
  TimelineCommentEditor,
  TimelineCommentHeading,
  TimelineSpacer
} from './TimelineAnnotations'
import { TimelineCommentActions, type TimelineCommentTarget } from './TimelineCommentActions'
import {
  addTimelineBlockComment,
  changeTimelineComment,
  timelineBlockHeading,
  timelineBlockStart,
  type TimelineCommentLocation
} from '../workspace/timeline-comments'
import { ActivityDraftCard, ActivityHistoryCard } from './ActivityCard'
import { TimelineHeader } from './TimelineHeader'
import { TimelineViewToolbar } from './TimelineViewToolbar'
import { formatResourceDate } from './resourceDate'
import {
  TimelineExpansionContext,
  TimelineHeaderExpansionContext
} from '../workspace/timeline-view'
import { useTimelineState } from '../workspace/useTimelineState'
import {
  timelineRows,
  timelineRowHidden,
  timelineConnections,
  timelineWindow,
  type TimelineCardRow
} from '../workspace/timeline-rows'
import { useTimelineCommentGroups } from '../workspace/useTimelineCommentGroups'
import { useHistoryWindow } from '../workspace/useHistoryWindow'
import './timeline.css'
import type { ConversationAccessState } from '../../../shared/conversation-access'
import { ConversationAccessNotice } from './ConversationAccessNotice'
import type { AgentRun } from '../../../shared/agent'
import { useAgentHistory } from '../backend/useAgentHistory'
import { timelineEntries } from '../workspace/timeline-entries'
import { firstPendingActivity, latestActivityRuns } from '../workspace/activity-order'
import { AgentTurnCard } from './agent-chain/AgentTurnCard'
import {
  SearchHighlightContext,
  SearchHighlightFieldContext
} from '../workspace/search-highlight-context'
import {
  timelineMatchesSearch,
  timelineDraftMatchesSearch,
  type TimelineSearch
} from '../workspace/timeline-search'

type CommentEdit =
  { location: TimelineCommentLocation; text: string } | { beforeRowId: string; agentRunId?: string }

function TimelineMarker({
  timestamp,
  onEdit
}: {
  timestamp?: string
  onEdit?: () => void
}): React.JSX.Element {
  const label = timestamp ? formatResourceDate(timestamp) : 'Not run yet'
  if (onEdit)
    return (
      <button
        type="button"
        className="timeline-editor__timeline-marker"
        aria-label={`Edit timeline block comment · ${label}`}
        data-tooltip={label}
        onDoubleClick={onEdit}
        onClick={(event) => {
          if (event.detail === 0) onEdit()
        }}
      />
    )
  return (
    <span
      className="timeline-editor__timeline-marker"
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

export function TimelineEditor({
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
  const [editorCursor, setEditorCursor] = useState<TimelineEditorCursor>()
  const [commentTarget, setCommentTarget] = useState<TimelineCommentTarget>()
  const [editingComment, setEditingComment] = useState<CommentEdit>()
  const [seekingComment, setSeekingComment] = useState<string>()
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
  } = useTimelineState(conversation.conversation_id, allRuns, ownAgentRuns)
  const commentGroups = useTimelineCommentGroups(expansion)
  const [search, setSearch] = useState<TimelineSearch>({ query: '', kind: 'all', field: 'all' })
  const searchTerms = useMemo(
    () => search.query.trim().split(/\s+/).filter(Boolean),
    [search.query]
  )
  const timeline = useRef<HTMLDivElement>(null)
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
  const searching = Boolean(search.query.trim()) || search.kind !== 'all'
  const readAll = searching || !!seekingComment
  const history = useActivityHistory(conversation.conversation_id, connected, revision, readAll)
  const agentHistory = useAgentHistory(
    conversation.conversation_id,
    connected,
    agentRevision,
    readAll
  )
  const hasOlder = history.hasOlder || agentHistory.hasOlder
  const loadingOlder = history.loadingOlder || agentHistory.loadingOlder
  const historyError = history.error || agentHistory.error

  async function loadOlder(): Promise<boolean> {
    const requests = [
      ...(history.hasOlder ? [history.loadOlder()] : []),
      ...(agentHistory.hasOlder ? [agentHistory.loadOlder()] : [])
    ]
    const loaded = await Promise.all(requests)
    return loaded.some(Boolean)
  }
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
  function insertAt(textId: string, command: TimelineCommand, input: ActivityInput): void {
    if (scopeBlocked) return
    updateSearch({ query: '', kind: 'all', field: 'all' })
    const id = crypto.randomUUID()
    const after = crypto.randomUUID()
    const group = rows.find((row) => row.kind === 'editor')?.groupId
    if (group) commentGroups.setExpanded(group, true)
    setBlocks((previous) => insertTimelineTool(previous, textId, command, input, id, after))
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
  const cards = timelineEntries(recorded, ownRuns, agentHistory.items, ownAgentRuns)
  const visibleIds = new Set(
    cards.filter((entry) => timelineMatchesSearch(entry, search)).map((entry) => entry.id)
  )
  const visibleDraftIds = new Set(
    blocks.flatMap((block) =>
      block.type === 'tool' &&
      !byCard.has(block.id) &&
      timelineDraftMatchesSearch(block.input, search)
        ? [block.id]
        : []
    )
  )
  const activeLock =
    lockedId && (visibleIds.has(lockedId) || visibleDraftIds.has(lockedId)) ? lockedId : undefined
  useTimelineScrollLock(timeline, activeLock, releaseLock)
  useLayoutEffect(() => {
    const panel = timeline.current?.closest<HTMLElement>('.workspace-tabs__panel')
    if (panel) panel.scrollTop = 0
  }, [search.query, search.kind, search.field])
  function updateSearch(next: TimelineSearch): void {
    setLockedId(undefined)
    setSearch(next)
  }
  const rows = timelineRows(
    blocks,
    cards,
    allRuns,
    visibleIds,
    visibleDraftIds,
    searching,
    editorCursor,
    hasOlder || history.loading || agentHistory.loading
  )
  const cardIds = cards.map((card) => card.id)
  const { first, revealFrom } = useHistoryWindow(
    conversation.conversation_id,
    cardIds,
    timeline,
    ready && connected && !history.loading && !agentHistory.loading && !readAll && !activeLock,
    true,
    hasOlder && !historyError ? loadOlder : undefined
  )
  const renderedRows = first > 0 && !searching ? timelineWindow(rows, cardIds[first]) : rows
  const connectedRows = timelineConnections(renderedRows, commentGroups.isExpanded)
  const newComment = editingComment && 'beforeRowId' in editingComment ? editingComment : undefined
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
    location: TimelineCommentLocation,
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
    setBlocks((previous) => changeTimelineComment(previous, commentTarget.location, content))
  }
  function editBlockComment(row: TimelineCardRow): void {
    if (scopeBlocked) return
    setLockedId(undefined)
    setCommentTarget(undefined)
    const heading = timelineBlockHeading(rows, row)
    if (heading) {
      setEditingComment({ location: heading.location, text: heading.text })
      return
    }
    const first = timelineBlockStart(rows, row)
    if (hasOlder && first.id === cards[0]?.id) {
      if (!historyError) setSeekingComment(row.id)
      return
    }
    revealFrom(first.id)
    setEditingComment({
      beforeRowId: first.id,
      agentRunId:
        first.kind === 'activity' && first.entry.kind === 'agent' ? first.entry.run?.id : undefined
    })
  }
  const finishSeekingComment = useEffectEvent((id: string) => {
    setSeekingComment(undefined)
    if (historyError) return
    const row = rows.find(
      (row): row is TimelineCardRow =>
        (row.kind === 'activity' || row.kind === 'draft') && row.id === id
    )
    if (row) editBlockComment(row)
  })
  useEffect(() => {
    if (!seekingComment || history.loading || agentHistory.loading || loadingOlder) return
    if (hasOlder && !historyError) return
    const frame = requestAnimationFrame(() => finishSeekingComment(seekingComment))
    return () => cancelAnimationFrame(frame)
  }, [seekingComment, history.loading, agentHistory.loading, loadingOlder, hasOlder, historyError])

  function renderCommentEditor(location: TimelineCommentLocation): React.JSX.Element | null {
    if (
      !editingComment ||
      !('location' in editingComment) ||
      editingComment.location.blockId !== location.blockId ||
      editingComment.location.offset !== location.offset
    )
      return null
    return (
      <TimelineCommentEditor
        key={`comment-edit:${location.blockId}:${location.offset}`}
        text={editingComment.text}
        onSave={(text) => {
          setBlocks((previous) => changeTimelineComment(previous, location, text))
          setEditorCursor(undefined)
          setEditingComment(undefined)
        }}
        onCancel={() => setEditingComment(undefined)}
      />
    )
  }
  function renderText(
    block: Extract<TimelineEditorBlock, { type: 'text' }>,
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
      <TimelineCommandMenu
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
          setBlocks((previous) => insertTimelineComment(previous, block.id, location))
          moveEditor(location.start + 2)
        }}
        onBoundaryKey={(key, caret) => {
          const current = blocks.at(-1)
          if (current?.type !== 'text') return
          const next = timelineEditorBoundary(current.text, prefix.length + caret, key)
          if (!next) return
          if (
            next.text !== current.text &&
            !timelineCommentsAllowed(next.text, false, initialNeedsBreak)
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
        removeTimelineTool(removeTimelineTool(previous, run?.cardId ?? ''), id ?? '')
      )
      history.refresh()
    } catch (error) {
      history.refresh()
      throw error
    }
  }
  if (!ready)
    return (
      <div className="timeline">
        <p role={loadError ? 'alert' : 'status'}>{loadError || 'Loading timeline editor…'}</p>
        {loadError && (
          <button type="button" onClick={retryLoad}>
            Retry loading editor
          </button>
        )}
      </div>
    )
  return (
    <TimelineHeaderExpansionContext.Provider value={headerExpansion}>
      <div
        className="timeline"
        ref={timeline}
        data-tool-locked={Boolean(activeLock)}
        data-compact={compactView}
      >
        <TimelineHeader
          conversation={conversation}
          search={search}
          onSearchChange={updateSearch}
          agentBusy={agentBusy}
        >
          <TimelineViewToolbar
            compact={compactView}
            onToggleCompact={() => setCompactView((value) => !value)}
            allExpanded={expansion?.expanded ?? false}
            onToggleAll={() => expandAll(!expansion?.expanded)}
            headersExpanded={headerExpansion?.expanded ?? false}
            onToggleHeaders={() => expandHeaders(!headerExpansion?.expanded)}
          />
        </TimelineHeader>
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
            <div className="timeline__editor">
              {loadingOlder && (
                <p className="activity-muted" role="status">
                  {seekingComment
                    ? 'Finding the start of the timeline block…'
                    : searching
                      ? 'Searching earlier history…'
                      : 'Loading earlier timeline entries…'}
                </p>
              )}
              {searching &&
                !hasOlder &&
                !history.loading &&
                !agentHistory.loading &&
                visibleIds.size === 0 &&
                visibleDraftIds.size === 0 && (
                  <p className="activity-muted" role="status">
                    No matching activities or agent messages.
                  </p>
                )}
              {renderedRows.map((row) => {
                if (row.kind === 'comment') {
                  const commentEditor = renderCommentEditor(row.location)
                  if (commentEditor) return commentEditor
                  return (
                    <TimelineCommentHeading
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
                const hidden = timelineRowHidden(row, commentGroups.isExpanded)
                if (row.kind === 'spacer')
                  return (
                    <TimelineSpacer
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
                const addingComment =
                  newComment &&
                  (newComment.beforeRowId === row.id ||
                    (newComment.agentRunId &&
                      entry?.kind === 'agent' &&
                      newComment.agentRunId === entry.run?.id))
                return (
                  <Fragment
                    key={
                      entry?.kind === 'agent' && entry.run ? `agent-run-${entry.run.id}` : row.id
                    }
                  >
                    {addingComment && !scopeBlocked && (
                      <TimelineCommentEditor
                        text=""
                        onSave={(text) => {
                          const heading = timelineBlockHeading(rows, row)
                          setBlocks((previous) =>
                            heading
                              ? changeTimelineComment(previous, heading.location, text)
                              : addTimelineBlockComment(previous, rows, row, text)
                          )
                          setEditingComment(undefined)
                        }}
                        onCancel={() => setEditingComment(undefined)}
                      />
                    )}
                    <div
                      className="timeline-editor__tool"
                      id={
                        row.kind === 'draft' ? `activity-draft-${row.id}` : `activity-row-${row.id}`
                      }
                      data-activity-tool={row.id}
                      data-history-entry
                      data-timeline-connect={connectedRows.has(row.id)}
                      data-locked={lockedId === row.id}
                      hidden={hidden}
                    >
                      <TimelineMarker
                        onEdit={scopeBlocked ? undefined : () => editBlockComment(row)}
                        timestamp={
                          entry?.kind === 'agent'
                            ? (entry.turn?.committed_at ?? entry.run?.startedAt)
                            : (entry?.activity?.recorded_at ?? entry?.run?.startedAt)
                        }
                      />
                      <TimelineExpansionContext.Provider
                        value={!row.hidden ? expansion : undefined}
                      >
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
                              setBlocks((previous) => removeTimelineTool(previous, row.id))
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
                      </TimelineExpansionContext.Provider>
                    </div>
                  </Fragment>
                )
              })}
            </div>
          </SearchHighlightContext.Provider>
        </SearchHighlightFieldContext.Provider>
        {commentTarget && (
          <TimelineCommentActions
            key={`${commentTarget.location.blockId}:${commentTarget.location.offset}`}
            target={commentTarget}
            onEdit={() => setEditingComment(commentTarget)}
            onDelete={() => changeComment(null)}
            onClose={() => setCommentTarget(undefined)}
          />
        )}
      </div>
    </TimelineHeaderExpansionContext.Provider>
  )
}
