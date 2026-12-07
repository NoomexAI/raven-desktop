import type { Appearance, AppearanceSelection, ThemeDraft } from './appearance'
import type { NativeMenuApi } from './title-bar-menu'
import type { ConfigurationValues, RuntimeSettings, SystemSettingsSnapshot } from './configuration'
import type { NavigationApi } from './navigation'
import type { RetrievalApi } from './retrieval'
import type { ActivitiesApi } from './activities'
import type { AgentApi } from './agent'
import type { ConversationAccessApi } from './conversation-access'
import type { ProfilesApi } from './profiles'
import type { WindowViewApi } from './window-view'
import type { KeyboardShortcut } from './keyboard-shortcuts'

export const backendChannels = {
  runtimeSettings: 'backend:runtime-settings',
  updateRuntimeSettings: 'backend:update-runtime-settings',
  resetRuntimeSettings: 'backend:reset-runtime-settings',
  systemSettings: 'backend:system-settings',
  updateSystemSettings: 'backend:update-system-settings',
  restartApplication: 'desktop:restart-application',
  appearance: 'desktop:appearance',
  setAppearance: 'desktop:set-appearance',
  toggleThemeMode: 'desktop:toggle-theme-mode',
  setThemeWeight: 'desktop:set-theme-weight',
  createTheme: 'desktop:create-theme',
  deleteTheme: 'desktop:delete-theme',
  appearanceChanged: 'desktop:appearance-changed',
  focusCommandPalette: 'desktop:focus-command-palette',
  toggleStatusHistory: 'desktop:toggle-status-history',
  status: 'backend:status',
  statusChanged: 'backend:status-changed',
  statusHistory: 'desktop:status-history',
  statusHistoryChanged: 'desktop:status-history-changed',
  modelStatus: 'backend:model-status',
  ollamaModels: 'backend:ollama-models',
  ollamaCapabilities: 'backend:ollama-capabilities',
  ollamaDefaults: 'backend:ollama-defaults',
  liteLLMCatalog: 'backend:litellm-catalog',
  configureModels: 'backend:configure-models',
  openQuickAccess: 'desktop:open-quick-access',
  closeWindow: 'desktop:close-window',
  legalText: 'desktop:legal-text',
  clipboardText: 'desktop:clipboard-text',
  closeQuickAccess: 'desktop:close-quick-access',
  quickAccessRoute: 'desktop:quick-access-route',
  quickAccessRouteChanged: 'desktop:quick-access-route-changed',
  quickAccessTasks: 'desktop:quick-access-tasks',
  quickAccessTasksChanged: 'desktop:quick-access-tasks-changed',
  cancelQuickAccessTask: 'desktop:cancel-quick-access-task',
  conversations: 'backend:conversations',
  conversation: 'backend:conversation',
  sidebarConversations: 'backend:sidebar-conversations',
  conversationEdited: 'backend:conversation-edited',
  createConversation: 'backend:create-conversation',
  setConversationPinned: 'backend:set-conversation-pinned',
  renameConversation: 'backend:rename-conversation',
  deleteConversation: 'backend:delete-conversation',
  knowledges: 'backend:knowledges',
  knowledgesChanged: 'backend:knowledges-changed',
  knowledgeFiles: 'backend:knowledge-files',
  pickKnowledgeFiles: 'backend:pick-knowledge-files',
  enqueueIngestion: 'backend:enqueue-ingestion',
  ingestionQueue: 'backend:ingestion-queue',
  ingestionQueueChanged: 'backend:ingestion-queue-changed',
  startIngestionQueue: 'backend:start-ingestion-queue',
  pauseIngestionQueue: 'backend:pause-ingestion-queue',
  cancelIngestionQueue: 'backend:cancel-ingestion-queue',
  clearIngestionHistory: 'backend:clear-ingestion-history',
  removeKnowledgeFile: 'backend:remove-knowledge-file',
  createKnowledge: 'backend:create-knowledge',
  updateKnowledgeSummary: 'backend:update-knowledge-summary',
  deleteKnowledge: 'backend:delete-knowledge'
} as const

export type LegalDocument = 'license' | 'third-party-notices'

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

export type RetrievalSelection = {
  knowledge_name: string
  file_id?: string | null
  file_name?: string | null
}

export type ConversationSidebarPage = {
  pinned: Conversation[]
  items: Conversation[]
  next_cursor: string | null
}

export type Conversation = {
  conversation_id: string
  title: string
  pinned: boolean
  created_at: string
  last_edited: string
  scope: {
    selections: RetrievalSelection[]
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

export type KnowledgeFileSelection = { id: string; path: string }

export type QuickAccessTaskSection = 'models' | 'ingestion'
export const quickAccessSections = [
  'general',
  'configuration',
  'models',
  'ingestion',
  'themes'
] as const
export type QuickAccessSection = (typeof quickAccessSections)[number]
export const defaultQuickAccessSection = quickAccessSections[0]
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
  id?: string
  startedAt?: string
  status: 'starting' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  cancelling: boolean
  error?: string
  knowledge?: string
  sourcePath?: string
  events?: OperationEvent[]
  eventsUnavailable?: boolean
  statusError?: string
}
export type StatusHistoryEntry = {
  id: string
  kind: 'startup' | QuickAccessTaskSection | 'retrieval' | 'reconstruction' | 'activity' | 'agent'
  label: string
  knowledge?: string
  startedAt: string
  status: QuickAccessTask['status']
  events: OperationEvent[]
  error?: string
  eventsUnavailable?: boolean
}
export type QuickAccessTasks = Partial<Record<QuickAccessTaskSection, QuickAccessTask>>

export type IngestionQueueItem = {
  id: string
  knowledge: string
  sourcePath: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  task?: QuickAccessTask
}

export type IngestionQueueSnapshot = {
  mode: 'idle' | 'running' | 'paused' | 'cancelling'
  activeId?: string
  items: IngestionQueueItem[]
  completedByKnowledge: Record<string, number>
}

export function taskIsActive(task?: QuickAccessTask): boolean {
  return task?.status === 'starting' || task?.status === 'queued' || task?.status === 'running'
}

export interface BackendApi
  extends
    NavigationApi,
    RetrievalApi,
    ActivitiesApi,
    AgentApi,
    ConversationAccessApi,
    ProfilesApi,
    GeneralApi,
    PackApi,
    WindowViewApi,
    NativeMenuApi {
  getRuntimeSettings(): Promise<RuntimeSettings>
  updateRuntimeSettings(changes: ConfigurationValues, revision: number): Promise<RuntimeSettings>
  resetRuntimeSettings(revision: number): Promise<RuntimeSettings>
  getSystemSettings(): Promise<SystemSettingsSnapshot>
  updateSystemSettings(
    changes: ConfigurationValues,
    revision: string
  ): Promise<SystemSettingsSnapshot>
  restartApplication(): Promise<void>
  getAppearance(): Promise<Appearance>
  setAppearance(value: AppearanceSelection): Promise<Appearance>
  toggleThemeMode(): Promise<Appearance>
  setThemeWeight(weight: number): Promise<Appearance>
  createTheme(value: ThemeDraft, overwriteId?: string): Promise<Appearance>
  deleteTheme(id: string): Promise<Appearance>
  onAppearanceChanged(listener: (value: Appearance) => void): () => void
  onFocusCommandPalette(listener: () => void): () => void
  onToggleStatusHistory(listener: () => void): () => void
  onKeyboardShortcut(listener: (shortcut: KeyboardShortcut) => void): () => void
  getStatus(): Promise<BackendStatus>
  onStatusChange(listener: (status: BackendStatus) => void): () => void
  getStatusHistory(): Promise<StatusHistoryEntry[]>
  onStatusHistory(listener: (entry: StatusHistoryEntry) => void): () => void
  getModelStatus(): Promise<ModelStatus>
  listOllamaModels(): Promise<string[]>
  getOllamaModelCapabilities(model: string): Promise<string[]>
  getOllamaModelDefaults(model: string): Promise<OllamaModelDefaults>
  getLiteLLMCatalog(): Promise<LiteLLMCatalog>
  configureModels(pair: ModelPair): Promise<void>
  openQuickAccess(section?: QuickAccessSection, knowledge?: string): Promise<void>
  closeWindow(): Promise<void>
  getLegalText(document: LegalDocument): Promise<string>
  readClipboardText(): Promise<string>
  writeClipboardText(text: string): Promise<void>
  closeQuickAccess(): Promise<void>
  getQuickAccessRoute(): Promise<QuickAccessRoute>
  onQuickAccessRoute(listener: (route: QuickAccessRoute) => void): () => void
  getQuickAccessTasks(): Promise<QuickAccessTasks>
  onQuickAccessTasks(listener: (tasks: QuickAccessTasks) => void): () => void
  cancelQuickAccessTask(section: QuickAccessTaskSection): Promise<void>
  listConversations(): Promise<Conversation[]>
  getConversation(id: string): Promise<Conversation | null>
  listSidebarConversations(after?: string): Promise<ConversationSidebarPage>
  onConversationEdited(listener: () => void): () => void
  createConversation(selections: RetrievalSelection[]): Promise<Conversation>
  setConversationPinned(id: string, pinned: boolean): Promise<Conversation>
  renameConversation(id: string, title: string): Promise<Conversation>
  deleteConversation(id: string): Promise<void>
  listKnowledges(): Promise<Knowledge[]>
  onKnowledgesChanged(listener: () => void): () => void
  listKnowledgeFiles(name: string): Promise<KnowledgeFile[]>
  pickKnowledgeFiles(): Promise<KnowledgeFileSelection[]>
  enqueueIngestion(name: string, selectionIds: string[], start: boolean): Promise<void>
  getIngestionQueue(): Promise<IngestionQueueSnapshot>
  onIngestionQueue(listener: (queue: IngestionQueueSnapshot) => void): () => void
  startIngestionQueue(): Promise<void>
  pauseIngestionQueue(): Promise<void>
  cancelIngestionQueue(): Promise<void>
  clearIngestionHistory(knowledge?: string): Promise<void>
  removeKnowledgeFile(name: string, fileId: string): Promise<void>
  createKnowledge(name: string, summary: string): Promise<Knowledge>
  updateKnowledgeSummary(name: string, summary: string): Promise<Knowledge>
  deleteKnowledge(name: string): Promise<void>
}
import type { GeneralApi } from './general'
import type { PackApi } from './pack'
import type { OllamaModelDefaults } from './model-defaults'
