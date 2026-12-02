import { useEffect, useRef, useState } from 'react'
import type { AgentRun, AgentTurn } from '../../../shared/agent'
import { taskIsActive, type Conversation } from '../../../shared/backend'
import { AgentComposer } from './AgentComposer'
import { ChatMarkdown } from './ChatMarkdown'
import { AgentResponseActions } from './AgentResponseActions'
import './agent-panel.css'
import type { ConversationAccessState } from '../../../shared/conversation-access'
import { ConversationAccessNotice } from './ConversationAccessNotice'
import { useAgentScroll } from '../backend/useAgentScroll'
import { useHistoryWindow } from '../workspace/useHistoryWindow'
import { useStreamedText } from '../backend/useStreamedText'

function Reply({
  response,
  thinking,
  tools,
  streaming = false,
  thinkingStreaming = false,
  completed = false,
  onOpenChain
}: {
  response: string
  thinking: string
  tools: { call_id: string; name: string; ok?: boolean | null }[]
  streaming?: boolean
  thinkingStreaming?: boolean
  completed?: boolean
  onOpenChain?: () => void
}): React.JSX.Element {
  const visibleResponse = useStreamedText(response, streaming)
  const visibleThinking = useStreamedText(thinking, streaming)
  const finished = completed && visibleResponse === response && visibleThinking === thinking
  return (
    <div className="agent-reply">
      {thinking && (
        <details className="agent-reply__thinking" data-streaming={streaming && thinkingStreaming}>
          <summary>
            <span className="agent-reply__thinking-label">Thinking</span>
          </summary>
          <div className="agent-reply__text">
            <ChatMarkdown>{visibleThinking}</ChatMarkdown>
          </div>
        </details>
      )}
      {!!tools.length && (
        <details>
          <summary>Tools · {tools.length}</summary>
          <ul>
            {tools.map((tool) => (
              <li key={tool.call_id}>
                {tool.name.replaceAll('_', ' ')}
                {tool.ok === true ? ' · Done' : tool.ok === false ? ' · Failed' : ' · Running'}
              </li>
            ))}
          </ul>
        </details>
      )}
      {(visibleResponse || finished) && (
        <div className="agent-reply__text">
          {visibleResponse && <ChatMarkdown>{visibleResponse}</ChatMarkdown>}
          {finished && <AgentResponseActions response={response} onOpenChain={onOpenChain} />}
        </div>
      )}
    </div>
  )
}

export function AgentPanel({
  conversation,
  connected,
  runs,
  activityBusy,
  modelsReady,
  llmModel,
  access,
  submitting = false,
  onSubmissionChange,
  onOpenChain
}: {
  conversation?: Conversation
  connected: boolean
  runs: AgentRun[]
  activityBusy: boolean
  modelsReady: boolean
  llmModel?: string
  access?: ConversationAccessState
  submitting?: boolean
  onSubmissionChange?: (conversationId: string, pending: boolean) => void
  onOpenChain?: (turnId: string, query: string) => void
}): React.JSX.Element {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [history, setHistory] = useState<{ id: string; turns: AgentTurn[] }>()
  const [loadedKey, setLoadedKey] = useState('')
  const [failure, setFailure] = useState<{ id?: string; message: string }>()
  const [refresh, setRefresh] = useState(0)
  const scroll = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const pendingSubmissions = useRef(new Set<string>())
  const id = conversation?.conversation_id
  const scopeBlocked = access?.access?.readOnly === true || (connected && !access?.access)
  const ownRuns = runs.filter((run) => run.conversationId === id)
  const active = ownRuns.find(taskIsActive)
  const revision = ownRuns
    .filter((run) => run.status === 'completed')
    .map((run) => run.id)
    .join(',')
  const turns = history && history.id === id ? history.turns : []
  const saved = new Set(turns.map((turn) => turn.turn_id))
  const pending = ownRuns.filter((run) => !run.turnId || !saved.has(run.turnId))
  const loadKey = `${id}:${revision}:${refresh}`
  const loading = connected && !!id && loadedKey !== loadKey
  const error = failure?.id === id ? failure?.message : ''
  const followLatest = useAgentScroll(
    scroll,
    content,
    id,
    history?.id === id || loadedKey === loadKey || (!connected && pending.length > 0)
  )
  const { first } = useHistoryWindow(
    id,
    turns.map((turn) => turn.turn_id),
    content,
    !loading && history?.id === id
  )
  // One keyed list keeps the live reply mounted when its committed turn enters history.
  const messages: { key: string; turn?: AgentTurn; run?: AgentRun }[] = [
    ...turns.slice(first).map((turn) => ({ key: turn.turn_id, turn })),
    ...pending.map((run) => ({ key: run.turnId ?? run.id, run }))
  ]
  useEffect(() => {
    if (!id || !connected) return
    let current = true
    void window.api.getAgentHistory(id).then(
      (turns) => {
        if (current) {
          setHistory({ id, turns })
          setLoadedKey(loadKey)
          setFailure(undefined)
        }
      },
      (error) => {
        if (current) {
          setFailure({ id, message: String(error) })
          setLoadedKey(loadKey)
        }
      }
    )
    return () => {
      current = false
    }
  }, [id, connected, loadKey])
  async function send(): Promise<void> {
    if (scopeBlocked) return
    if (
      !id ||
      active ||
      submitting ||
      pendingSubmissions.current.has(id) ||
      activityBusy ||
      !connected ||
      !modelsReady ||
      !drafts[id]?.trim()
    )
      return
    const query = drafts[id]
    pendingSubmissions.current.add(id)
    onSubmissionChange?.(id, true)
    setFailure(undefined)
    try {
      followLatest(id)
      await window.api.sendAgentMessage(id, query)
      setDrafts((previous) => ({ ...previous, [id]: previous[id] === query ? '' : previous[id] }))
    } catch (error) {
      setFailure({ id, message: String(error) })
    } finally {
      pendingSubmissions.current.delete(id)
      onSubmissionChange?.(id, false)
    }
  }
  return (
    <section className="agent-panel" aria-label="Agent">
      <header className="agent-panel__header">
        <h2>Agent</h2>
        {id && (
          <button
            type="button"
            data-tooltip="Refresh conversation"
            aria-label="Refresh conversation"
            onClick={() => setRefresh((value) => value + 1)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="M16 8a6 6 0 1 0 0 5M16 3v5h-5" />
            </svg>
          </button>
        )}
      </header>
      {!id ? (
        <p className="agent-panel__empty">Open a conversation to work with the agent.</p>
      ) : (
        <>
          <div
            className="agent-panel__messages"
            ref={scroll}
            tabIndex={0}
            aria-live="polite"
            aria-relevant="additions text"
          >
            <div className="agent-panel__history" ref={content}>
              {loading && <p className="agent-panel__hint">Loading conversation…</p>}
              {!loading && !turns.length && !pending.length && (
                <p className="agent-panel__hint">
                  Ask the agent to investigate this conversation’s documents.
                </p>
              )}
              {messages.map(({ key, turn, run }) => (
                <article className="agent-turn" key={key} data-history-entry>
                  <div className="agent-query">
                    <ChatMarkdown>{turn?.user_query ?? run!.query}</ChatMarkdown>
                  </div>
                  {(turn?.result || run) && (
                    <Reply
                      response={turn?.result?.response ?? run?.response ?? ''}
                      thinking={turn?.result?.thinking ?? run?.thinking ?? ''}
                      tools={turn?.result?.tool_calls ?? run?.tools ?? []}
                      streaming={taskIsActive(run)}
                      thinkingStreaming={
                        connected &&
                        !run?.cancelling &&
                        run?.events?.findLast(({ type }) => type.startsWith('chat.'))?.type ===
                          'chat.thinking_delta'
                      }
                      completed={Boolean(turn?.result) || run?.status === 'completed'}
                      onOpenChain={
                        onOpenChain && (turn || run?.turnId)
                          ? () =>
                              onOpenChain(
                                turn?.turn_id ?? run!.turnId!,
                                turn?.user_query ?? run!.query
                              )
                          : undefined
                      }
                    />
                  )}
                  {turn?.result?.iteration_limit_reached && (
                    <p className="agent-panel__hint">The agent reached its iteration limit.</p>
                  )}
                  {run && taskIsActive(run) && (run.cancelling || !run.response) && (
                    <p className="agent-panel__hint">
                      {run.cancelling ? (
                        'Stopping…'
                      ) : (
                        <span className="agent-panel__working-label">Working…</span>
                      )}
                    </p>
                  )}
                  {(run?.error || run?.statusError) && (
                    <p className="agent-panel__error">{run.error || run.statusError}</p>
                  )}
                </article>
              ))}
            </div>
          </div>
          <AgentComposer
            readOnly={scopeBlocked}
            modelName={llmModel}
            value={drafts[id] ?? ''}
            onChange={(value) => setDrafts((previous) => ({ ...previous, [id]: value }))}
            onSend={() => void send()}
            onStop={() => {
              if (active)
                void window.api
                  .cancelAgentRun(active.id)
                  .catch((error) => setFailure({ id, message: String(error) }))
            }}
            running={!!active}
            stopping={active?.cancelling === true}
            disabled={
              submitting ||
              scopeBlocked ||
              !connected ||
              !modelsReady ||
              activityBusy ||
              !drafts[id]?.trim()
            }
          >
            <ConversationAccessNotice state={access} connected={connected} />
            {error && (
              <p className="agent-panel__error" role="alert">
                {error}
              </p>
            )}
            {!connected && <p className="agent-panel__hint">Backend unavailable</p>}
            {connected && !modelsReady && (
              <p className="agent-panel__hint">Configure models to use the agent.</p>
            )}
            {activityBusy && (
              <p className="agent-panel__hint">Waiting for the manual activity to finish.</p>
            )}
          </AgentComposer>
        </>
      )}
    </section>
  )
}
