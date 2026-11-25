import type { AgentTurn, AgentRun } from '../../../../shared/agent'
import { taskIsActive } from '../../../../shared/backend'
import { agentChainDocument } from '../../workspace/agent-documents'
import { agentTurnSummary } from '../../workspace/agent-turn-summary'
import { ActivityResultDisclosure } from '../ActivityResultDisclosure'
import { ChatMarkdown } from '../ChatMarkdown'
import { formatResourceDate } from '../resourceDate'
import { AgentTurnChain } from './AgentTurnChain'
import { SearchHighlight } from '../SearchHighlight'

export function AgentTurnCard({
  conversationId,
  turn,
  run,
  connected
}: {
  conversationId: string
  turn?: AgentTurn
  run?: AgentRun
  connected: boolean
}): React.JSX.Element {
  const query = turn?.user_query ?? run?.query ?? ''
  const committed = !!turn?.result || run?.status === 'completed'
  const turnId = turn?.turn_id ?? run?.turnId
  const timestamp = turn?.committed_at ?? run?.startedAt
  const summary = agentTurnSummary(turn, run)
  return (
    <>
      <section className="activity-card agent-turn-card" aria-label="Agent message">
        <header className="activity-card__header">
          <h3>
            <SearchHighlight text="Agent message" field="name" />
          </h3>
          <span
            className="activity-card__status"
            data-status={committed ? 'completed' : run?.status}
          >
            {committed
              ? 'Committed'
              : taskIsActive(run)
                ? 'Running'
                : run?.status === 'cancelled'
                  ? 'Cancelled'
                  : 'Failed'}
          </span>
        </header>
        {timestamp && (
          <div className="activity-card__meta">
            <time dateTime={timestamp}>
              <SearchHighlight text={formatResourceDate(timestamp)} field="date" />
            </time>
          </div>
        )}
        <div className="agent-turn-card__query">
          <ChatMarkdown>{query}</ChatMarkdown>
        </div>
        {!committed && run?.error && <p role="alert">{run.error}</p>}
      </section>
      {committed && turnId && (
        <section className="activity-result" aria-label="Agent turn result">
          <ActivityResultDisclosure
            title={summary.title}
            description={summary.description}
            kind="agent"
            defaultOpen={false}
            lazy
            viewer={agentChainDocument(conversationId, turnId, query)}
          >
            <AgentTurnChain conversationId={conversationId} turnId={turnId} connected={connected} />
          </ActivityResultDisclosure>
        </section>
      )}
    </>
  )
}
