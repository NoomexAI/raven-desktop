import type { Conversation, QuickAccessTask } from './backend'
import type { EvidenceReference, ReconstructedFile } from './retrieval'
import type { AgentChain } from './agent-chain'

export type AgentTool = {
  call_id: string
  name: string
  ok?: boolean | null
  step?: number | null
  arguments?: Record<string, unknown>
  ui_summary?: Record<string, unknown>
  error?: Record<string, unknown> | null
}
export type AgentTurn = {
  turn_id: string
  user_query: string
  committed_at?: string
  result: {
    response: string
    thinking: string
    tool_calls: AgentTool[]
    iteration_limit_reached: boolean
    evidence?: EvidenceReference[]
    reconstructed_sources?: ReconstructedFile[]
  } | null
}
export type AgentHistoryPage = { items: AgentTurn[]; next_cursor: number | null }

export type AgentRun = QuickAccessTask & {
  id: string
  conversationId: string
  query: string
  turnId?: string
  operationId?: string
  response: string
  thinking: string
  tools: AgentTool[]
  conversation?: Conversation
}
export const agentChannels = {
  send: 'agent:send',
  cancel: 'agent:cancel',
  snapshot: 'agent:snapshot',
  changed: 'agent:changed',
  history: 'agent:history',
  countTurns: 'agent:count-turns',
  chain: 'agent:chain',
  reconstructSource: 'agent:reconstruct-source'
} as const
export interface AgentApi {
  sendAgentMessage(conversationId: string, query: string): Promise<void>
  cancelAgentRun(id: string): Promise<void>
  getAgentRuns(): Promise<AgentRun[]>
  onAgentRun(listener: (run: AgentRun) => void): () => void
  getAgentHistory(conversationId: string, after?: number): Promise<AgentHistoryPage>
  countAgentTurns(conversationId: string): Promise<number>
  getAgentChain(conversationId: string, turnId: string): Promise<AgentChain>
  reconstructAgentSource(
    tabId: string,
    conversationId: string,
    turnId: string,
    sourceKey: string
  ): Promise<void>
}
