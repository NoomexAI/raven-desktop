import { useEffect, useId, useState, type ReactNode } from 'react'
import type { AgentAction, AgentChain } from '../../../../shared/agent-chain'
import { errorMessage } from '../../backend/errorMessage'
import { ActivityResultDisclosure } from '../ActivityResultDisclosure'
import { MetadataContent } from '../ResultContent'
import { ChatMarkdown } from '../ChatMarkdown'
import { AgentActionResult } from './AgentActionResult'
import './agent-chain.css'

function CollapsibleField({
  title,
  children,
  className,
  defaultOpen = false
}: {
  title: string
  children: ReactNode
  className: string
  defaultOpen?: boolean
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="agent-chain__field agent-chain__field--collapsible">
      <dt>
        <button
          type="button"
          className="agent-chain__field-toggle"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          <span>{title}</span>
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="m6 8 4 4 4-4" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>
      </dt>
      <dd id={id} hidden={!expanded} className={className}>
        {children}
      </dd>
    </div>
  )
}

function resultTitle(action: AgentAction): string {
  const { name, arguments: args } = action
  if (action.ok === false) return `Failed ${name.replaceAll('_', ' ')}`
  if (name === 'list_knowledges') return 'Listed knowledges from the library'
  if (name === 'list_files') return `Listed files from ${args.knowledge_name}`
  if (name === 'list_sections')
    return `Listed sections from ${args.knowledge_name} / ${args.file_name}`
  if (['get_sections', 'open_section', 'read_section'].includes(name))
    return `Read sections from ${args.knowledge_name}`
  if (['open_file', 'read_file'].includes(name)) return `Read ${args.file_name ?? 'source file'}`
  if (name.endsWith('_retrieval')) {
    const query = String(args.query ?? '')
    return query
      ? `Retrieved sections for “${query.slice(0, 120)}${query.length > 120 ? '…' : ''}”`
      : 'Retrieved document sections'
  }
  if (name === 'list_activities' || name === 'list_all_activities')
    return 'Listed recorded activities'
  if (name === 'list_activities_from_turn') return `Listed activities from turn ${args.turn_id}`
  if (name === 'search_memory') {
    const query = String(args.query ?? '')
    return query
      ? `Searched conversation memory for “${query.slice(0, 120)}${query.length > 120 ? '…' : ''}”`
      : 'Searched conversation memory'
  }
  if (name === 'list_preferences') return 'Listed saved conversation preferences'
  if (name === 'save_preference') return 'Saved a conversation preference'
  if (name === 'remove_preference') return 'Removed a conversation preference'
  if (name === 'get_retrieval_scope') return 'Inspected the conversation scope'
  return `Result of ${name.replaceAll('_', ' ')}`
}

function ToolAction({
  action,
  chain,
  conversationId,
  connected,
  index
}: {
  action: AgentAction
  chain: AgentChain
  conversationId: string
  connected: boolean
  index: number
}): React.JSX.Element {
  const title = action.name.replaceAll('_', ' ')
  return (
    <details className="agent-chain__step" open>
      <summary className="agent-chain__tool-header">
        <span>{`${index + 1}. ${title}`}</span>
        <span
          className="activity-card__status"
          data-status={action.ok === false ? 'failed' : 'completed'}
        >
          {action.ok === false ? 'Failed' : 'Recorded'}
        </span>
      </summary>
      <dl className="agent-chain__fields agent-chain__tool-fields">
        <div className="agent-chain__field">
          <dt>Inputs</dt>
          <dd>
            {Object.keys(action.arguments).length ? (
              <MetadataContent item={action.arguments} />
            ) : (
              <p className="activity-muted">No inputs.</p>
            )}
          </dd>
        </div>
        <div className="agent-chain__field">
          <dt>Result</dt>
          <dd>
            <ActivityResultDisclosure
              kind={
                action.name === 'search_memory'
                  ? 'memory'
                  : ['list_preferences', 'save_preference', 'remove_preference'].includes(
                        action.name
                      )
                    ? 'preference'
                    : action.name.endsWith('_retrieval')
                      ? 'retrieval'
                      : action.name === 'list_files'
                        ? 'list_files'
                        : action.name === 'list_knowledges'
                          ? 'list_knowledges'
                          : 'list_sections'
              }
              title={resultTitle(action)}
              root
            >
              <AgentActionResult
                action={action}
                chain={chain}
                conversationId={conversationId}
                connected={connected}
              />
            </ActivityResultDisclosure>
          </dd>
        </div>
      </dl>
    </details>
  )
}

export function AgentTurnChain({
  conversationId,
  turnId,
  connected
}: {
  conversationId: string
  turnId: string
  connected: boolean
}): React.JSX.Element {
  const [loaded, setLoaded] = useState<{ key: string; chain: AgentChain }>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const key = JSON.stringify([conversationId, turnId])
  useEffect(() => {
    if (!connected) return
    let current = true
    void window.api.getAgentChain(conversationId, turnId).then(
      (chain) => {
        if (current) {
          setLoaded({ key, chain })
          setError('')
        }
      },
      (error) => {
        if (current) setError(errorMessage(error))
      }
    )
    return () => {
      current = false
    }
  }, [conversationId, turnId, key, connected, revision])
  const chain = loaded?.key === key ? loaded.chain : undefined
  if (!chain)
    return (
      <div className="agent-turn-chain">
        <p role="status">
          {error ||
            (!connected ? 'Connect to RAVEN to load this turn.' : 'Loading chain of actions…')}
        </p>
        {error && (
          <button
            type="button"
            disabled={!connected}
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry
          </button>
        )}
      </div>
    )
  return (
    <AgentTurnChainContent chain={chain} conversationId={conversationId} connected={connected} />
  )
}

export function AgentTurnChainContent({
  chain,
  conversationId,
  connected
}: {
  chain: AgentChain
  conversationId: string
  connected: boolean
}): React.JSX.Element {
  return (
    <dl className="agent-turn-chain agent-chain__fields">
      <div className="agent-chain__field">
        <dt>Prompt</dt>
        <dd>
          <ChatMarkdown>{chain.turn.user_query}</ChatMarkdown>
        </dd>
      </div>
      {chain.turn.result?.thinking && (
        <CollapsibleField title="Thinking" className="agent-chain__thinking-content">
          <ChatMarkdown>{chain.turn.result.thinking}</ChatMarkdown>
        </CollapsibleField>
      )}
      {chain.actions.length > 0 && (
        <CollapsibleField title="Tools" className="agent-chain__tools" defaultOpen>
          {chain.actions.map((action, index) => (
            <ToolAction
              key={action.call_id}
              action={action}
              chain={chain}
              conversationId={conversationId}
              connected={connected}
              index={index}
            />
          ))}
        </CollapsibleField>
      )}
      <div className="agent-chain__field" aria-label="Agent response">
        <dt>Response</dt>
        <dd>
          <ChatMarkdown>{chain.turn.result?.response ?? ''}</ChatMarkdown>
          {chain.turn.result?.iteration_limit_reached && (
            <p className="activity-muted">The agent reached its iteration limit.</p>
          )}
        </dd>
      </div>
    </dl>
  )
}
