import type { AgentHistoryPage, AgentTurn } from '../../../shared/agent'
import { usePagedHistory } from './usePagedHistory'

const readTurns = (id: string, after?: number): Promise<AgentHistoryPage> =>
  window.api.getAgentHistory(id, after)
const turnId = (turn: AgentTurn): string => turn.turn_id

export function useAgentHistory(
  conversationId: string | undefined,
  connected: boolean,
  revision: string,
  readAll = false
): ReturnType<typeof usePagedHistory<AgentTurn>> {
  return usePagedHistory(conversationId, connected, revision, readTurns, turnId, readAll)
}
