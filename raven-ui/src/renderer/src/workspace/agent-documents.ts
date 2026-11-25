import type { AgentSource } from '../../../shared/agent-chain'
import type { ViewerDocument } from './viewer'

export function agentChainDocument(
  conversationId: string,
  turnId: string,
  query: string
): ViewerDocument {
  return {
    kind: 'agent-chain',
    key: JSON.stringify(['agent-chain', conversationId, turnId]),
    title: `Chain of actions · ${query.replace(/\s+/g, ' ').slice(0, 64)}`,
    conversationId,
    turnId
  }
}
export function agentSourceDocument(
  conversationId: string,
  turnId: string,
  source: AgentSource
): ViewerDocument {
  return {
    kind: 'agent-source',
    key: JSON.stringify(['agent-source', conversationId, turnId, source.key]),
    title: source.file_name,
    conversationId,
    turnId,
    source
  }
}
