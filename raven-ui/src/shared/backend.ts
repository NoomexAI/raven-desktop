export const backendChannels = {
  status: 'backend:status',
  statusChanged: 'backend:status-changed',
  modelStatus: 'backend:model-status',
  ollamaModels: 'backend:ollama-models',
  configureModels: 'backend:configure-models',
  conversations: 'backend:conversations',
  createConversation: 'backend:create-conversation',
  setConversationPinned: 'backend:set-conversation-pinned',
  renameConversation: 'backend:rename-conversation',
  deleteConversation: 'backend:delete-conversation',
  knowledges: 'backend:knowledges',
  knowledgeFiles: 'backend:knowledge-files',
  createKnowledge: 'backend:create-knowledge'
} as const

export type BackendStatus =
  { state: 'starting' | 'connected' } | { state: 'unavailable'; message: string }

export type ModelSpecInput = {
  provider: string
  model: string
  apiKey?: string
  apiKeyRef?: string
  apiBase?: string
  options?: Record<string, number>
}

export type ModelPair = { llm: ModelSpecInput; embedding: ModelSpecInput }
export type ModelStatus = {
  models_loaded: boolean
  models: Record<keyof ModelPair, { provider: string; model: string } | null>
}

export type Conversation = {
  conversation_id: string
  title: string
  pinned: boolean
  created_at: string
  scope: {
    selections: { knowledge_name: string; file_id?: string | null; file_name?: string | null }[]
  }
}

export type Knowledge = {
  name: string
  user_summary: string
  created_at: string
}

export type KnowledgeFile = {
  file_id: string
  file_name: string
}

export interface BackendApi {
  getStatus(): Promise<BackendStatus>
  onStatusChange(listener: (status: BackendStatus) => void): () => void
  getModelStatus(): Promise<ModelStatus>
  listOllamaModels(): Promise<string[]>
  configureModels(pair: ModelPair): Promise<ModelStatus>
  listConversations(): Promise<Conversation[]>
  createConversation(knowledgeName?: string): Promise<Conversation>
  setConversationPinned(id: string, pinned: boolean): Promise<Conversation>
  renameConversation(id: string, title: string): Promise<Conversation>
  deleteConversation(id: string): Promise<void>
  listKnowledges(): Promise<Knowledge[]>
  listKnowledgeFiles(name: string): Promise<KnowledgeFile[]>
  createKnowledge(name: string, summary: string): Promise<Knowledge>
}
