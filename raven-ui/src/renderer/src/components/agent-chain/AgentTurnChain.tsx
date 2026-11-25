import { useEffect, useState } from 'react'
import type { AgentAction, AgentChain } from '../../../../shared/agent-chain'
import { errorMessage } from '../../backend/errorMessage'
import { ActivityResultDisclosure } from '../ActivityResultDisclosure'
import { MetadataContent } from '../ResultContent'
import { ChatMarkdown } from '../ChatMarkdown'
import { AgentActionResult } from './AgentActionResult'
import './agent-chain.css'
import { ResultTree } from '../ResultTree'
import type { ActivityIconKind } from '../ActivityIcon'

function actionIcon(name: string): ActivityIconKind {
  if (name === 'search_memory') return 'memory'
  if (['list_preferences', 'save_preference', 'remove_preference'].includes(name))
    return 'preference'
  if (name.endsWith('_retrieval')) return 'retrieval'
  if (['list_files', 'open_file', 'read_file'].includes(name)) return 'list_files'
  if (name === 'list_knowledges') return 'list_knowledges'
  return 'list_sections'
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
  const title = `${index + 1}. ${action.name.replaceAll('_', ' ')}`
  return (
    <ActivityResultDisclosure
      title={title}
      kind={actionIcon(action.name)}
      defaultOpen
      actions={
        <span
          className="activity-card__status"
          data-status={action.ok === false ? 'failed' : 'completed'}
        >
          {action.ok === false ? 'Failed' : 'Recorded'}
        </span>
      }
    >
      <dl className="agent-chain__fields">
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
            <AgentActionResult
              action={action}
              chain={chain}
              conversationId={conversationId}
              connected={connected}
            />
          </dd>
        </div>
      </dl>
    </ActivityResultDisclosure>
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
    <div className="agent-turn-chain">
      <ResultTree>
        <ActivityResultDisclosure title="Prompt" kind="prompt" defaultOpen>
          <ChatMarkdown>{chain.turn.user_query}</ChatMarkdown>
        </ActivityResultDisclosure>
        {chain.turn.result?.thinking && (
          <ActivityResultDisclosure title="Thinking" kind="thinking">
            <div className="agent-chain__thinking-content">
              <ChatMarkdown>{chain.turn.result.thinking}</ChatMarkdown>
            </div>
          </ActivityResultDisclosure>
        )}
        {chain.actions.length > 0 && (
          <ActivityResultDisclosure title="Tools" kind="tools" defaultOpen>
            <ResultTree>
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
            </ResultTree>
          </ActivityResultDisclosure>
        )}
        <ActivityResultDisclosure title="Response" kind="response" defaultOpen>
          <div aria-label="Agent response">
            <ChatMarkdown>{chain.turn.result?.response ?? ''}</ChatMarkdown>
            {chain.turn.result?.iteration_limit_reached && (
              <p className="activity-muted">The agent reached its iteration limit.</p>
            )}
          </div>
        </ActivityResultDisclosure>
      </ResultTree>
    </div>
  )
}
