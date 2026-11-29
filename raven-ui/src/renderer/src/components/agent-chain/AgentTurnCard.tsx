import type { AgentTurn, AgentRun } from '../../../../shared/agent'
import { taskIsActive } from '../../../../shared/backend'
import { agentChainDocument } from '../../workspace/agent-documents'
import { useContext, useId, useState } from 'react'
import { useTimelineDisclosure } from '../../workspace/timeline-view'
import { SearchHighlightFieldContext } from '../../workspace/search-highlight-context'
import { ActivityCardHeader } from '../ActivityCardHeader'
import { ResultPanel } from '../ResultPanel'
import { ChatMarkdown } from '../ChatMarkdown'
import { AgentTurnChain } from './AgentTurnChain'
import { ActivityMetadata, ActivityStatusDetails } from '../ActivityStatusDetails'
import { OpenInViewerButton } from '../OpenInViewerButton'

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
  const [expanded, setExpanded] = useTimelineDisclosure(!committed, true, 'header')
  const [activated, setActivated] = useState(expanded)
  if (expanded && !activated) setActivated(true)
  const bodyId = useId()
  const searchField = useContext(SearchHighlightFieldContext)
  return (
    <>
      <section className="activity-card agent-turn-card" aria-label="Agent message">
        <ActivityCardHeader
          title="Agent message"
          kind="agent"
          expanded={expanded}
          controls={`${bodyId} ${bodyId}-result`}
          onToggle={() => setExpanded((value) => !value)}
          status={
            <ActivityStatusDetails
              timestamp={timestamp}
              status={committed ? 'completed' : run?.status}
              label={
                committed
                  ? 'Committed'
                  : taskIsActive(run)
                    ? 'Running'
                    : run?.status === 'cancelled'
                      ? 'Cancelled'
                      : 'Failed'
              }
            />
          }
        >
          {committed && turnId && (
            <OpenInViewerButton document={agentChainDocument(conversationId, turnId, query)} />
          )}
        </ActivityCardHeader>
        <div id={bodyId} className="activity-card__body" hidden={!expanded}>
          {searchField === 'date' && <ActivityMetadata timestamp={timestamp} />}
          {!committed && (
            <div className="agent-turn-card__query">
              <ChatMarkdown>{query}</ChatMarkdown>
            </div>
          )}
          {!committed && run?.error && <p role="alert">{run.error}</p>}
        </div>
      </section>
      {committed && turnId && (
        <section
          className="activity-result"
          id={`${bodyId}-result`}
          hidden={!expanded}
          aria-label="Agent turn result"
        >
          {activated && (
            <ResultPanel embedded>
              <AgentTurnChain
                conversationId={conversationId}
                turnId={turnId}
                connected={connected}
              />
            </ResultPanel>
          )}
        </section>
      )}
    </>
  )
}
