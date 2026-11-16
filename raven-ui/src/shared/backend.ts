export const backendChannels = {
  status: 'backend:status',
  statusChanged: 'backend:status-changed',
  modelStatus: 'backend:model-status',
  ollamaModels: 'backend:ollama-models',
  liteLLMCatalog: 'backend:litellm-catalog',
  configureModels: 'backend:configure-models',
  openQuickAccess: 'desktop:open-quick-access',
  closeQuickAccess: 'desktop:close-quick-access',
  quickAccessRoute: 'desktop:quick-access-route',
  quickAccessRouteChanged: 'desktop:quick-access-route-changed',
  quickAccessTasks: 'desktop:quick-access-tasks',
  quickAccessTasksChanged: 'desktop:quick-access-tasks-changed',
  cancelQuickAccessTask: 'desktop:cancel-quick-access-task',
  conversations: 'backend:conversations',
  createConversation: 'backend:create-conversation',
  setConversationPinned: 'backend:set-conversation-pinned',
  renameConversation: 'backend:rename-conversation',
  deleteConversation: 'backend:delete-conversation',
  knowledges: 'backend:knowledges',
  knowledgeFiles: 'backend:knowledge-files',
  pickKnowledgeFile: 'backend:pick-knowledge-file',
  ingestKnowledgeFile: 'backend:ingest-knowledge-file',
  removeKnowledgeFile: 'backend:remove-knowledge-file',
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
  options?: Record<string, number | boolean | string[]>
}

export type ModelPair = { llm: ModelSpecInput; embedding: ModelSpecInput }
export type LiteLLMModel = { id: string; toolCalling?: boolean }
export type LiteLLMCatalog = Record<keyof ModelPair, Record<string, LiteLLMModel[]>>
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

export type KnowledgeFileSelection = { id: string; name: string }

export type QuickAccessSection = 'models' | 'ingestion'
export type QuickAccessRoute = { section: QuickAccessSection; knowledge?: string; revision: number }
export type OperationEvent = {
  id: string
  type: string
  timestamp: string
  task?: string
  model?: string
  provider?: string
  cached?: boolean
  stage?: string
  status?: string
  completed?: number
  total?: number
  finalError?: string
}
export type QuickAccessTask = {
  status: 'starting' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  cancelling: boolean
  error?: string
  knowledge?: string
  filename?: string
  events?: OperationEvent[]
  eventsUnavailable?: boolean
  statusError?: string
}
export type QuickAccessTasks = Partial<Record<QuickAccessSection, QuickAccessTask>>

export function taskIsActive(task?: QuickAccessTask): boolean {
  return task?.status === 'starting' || task?.status === 'queued' || task?.status === 'running'
}

export interface BackendApi {
  getStatus(): Promise<BackendStatus>
  onStatusChange(listener: (status: BackendStatus) => void): () => void
  getModelStatus(): Promise<ModelStatus>
  listOllamaModels(): Promise<string[]>
  getLiteLLMCatalog(): Promise<LiteLLMCatalog>
  configureModels(pair: ModelPair): Promise<void>
  openQuickAccess(section?: QuickAccessSection, knowledge?: string): Promise<void>
  closeQuickAccess(): Promise<void>
  getQuickAccessRoute(): Promise<QuickAccessRoute>
  onQuickAccessRoute(listener: (route: QuickAccessRoute) => void): () => void
  getQuickAccessTasks(): Promise<QuickAccessTasks>
  onQuickAccessTasks(listener: (tasks: QuickAccessTasks) => void): () => void
  cancelQuickAccessTask(section: QuickAccessSection): Promise<void>
  listConversations(): Promise<Conversation[]>
  createConversation(knowledgeName?: string): Promise<Conversation>
  setConversationPinned(id: string, pinned: boolean): Promise<Conversation>
  renameConversation(id: string, title: string): Promise<Conversation>
  deleteConversation(id: string): Promise<void>
  listKnowledges(): Promise<Knowledge[]>
  listKnowledgeFiles(name: string): Promise<KnowledgeFile[]>
  pickKnowledgeFile(): Promise<KnowledgeFileSelection | null>
  ingestKnowledgeFile(name: string, selectionId: string): Promise<void>
  removeKnowledgeFile(name: string, fileId: string): Promise<void>
  createKnowledge(name: string, summary: string): Promise<Knowledge>
}
