import type { Conversation, QuickAccessTask } from './backend'

export type AgentTool = { call_id: string; name: string; ok?: boolean | null }
export type AgentTurn = {
  turn_id: string
  user_query: string
  result: {
    response: string
    thinking: string
    tool_calls: AgentTool[]
    iteration_limit_reached: boolean
  } | null
}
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
  history: 'agent:history'
} as const
export interface AgentApi {
  sendAgentMessage(conversationId: string, query: string): Promise<void>
  cancelAgentRun(id: string): Promise<void>
  getAgentRuns(): Promise<AgentRun[]>
  onAgentRun(listener: (run: AgentRun) => void): () => void
  getAgentHistory(conversationId: string): Promise<AgentTurn[]>
}
