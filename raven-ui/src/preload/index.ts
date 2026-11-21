import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { backendChannels, type BackendApi } from '../shared/backend'
import { navigationChannels } from '../shared/navigation'
import { retrievalChannels } from '../shared/retrieval'
import { evidenceChannels } from '../shared/evidence'
import { activityChannels } from '../shared/activities'
import { agentChannels } from '../shared/agent'

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const receive = (_event: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, receive)
  return () => ipcRenderer.removeListener(channel, receive)
}

// Custom APIs for renderer
const api: BackendApi = {
  sendAgentMessage: (id, query) => ipcRenderer.invoke(agentChannels.send, id, query),
  cancelAgentRun: (id) => ipcRenderer.invoke(agentChannels.cancel, id),
  getAgentRuns: () => ipcRenderer.invoke(agentChannels.snapshot),
  onAgentRun: (listener) => subscribe(agentChannels.changed, listener),
  getAgentHistory: (id) => ipcRenderer.invoke(agentChannels.history, id),
  listActivities: (id, after) => ipcRenderer.invoke(activityChannels.list, id, after),
  runActivity: (id, card, input) => ipcRenderer.invoke(activityChannels.run, id, card, input),
  cancelActivity: (id) => ipcRenderer.invoke(activityChannels.cancel, id),
  removeActivity: (conversationId, activityId, runId) =>
    ipcRenderer.invoke(activityChannels.remove, conversationId, activityId, runId),
  getActivityRuns: () => ipcRenderer.invoke(activityChannels.snapshot),
  onActivityRun: (listener) => subscribe(activityChannels.changed, listener),
  exportEvidence: (document) => ipcRenderer.invoke(evidenceChannels.save, document),
  openEvidence: () => ipcRenderer.invoke(evidenceChannels.open),
  retrieve: (tabId, input) => ipcRenderer.invoke(retrievalChannels.start, tabId, input),
  reconstruct: (tabId, references) =>
    ipcRenderer.invoke(retrievalChannels.reconstruct, tabId, references),
  reconstructEvidence: (tabId, references) =>
    ipcRenderer.invoke(retrievalChannels.reconstructEvidence, tabId, references),
  cancelRetrieval: (tabId) => ipcRenderer.invoke(retrievalChannels.cancel, tabId),
  getRetrievalWorkspaces: () => ipcRenderer.invoke(retrievalChannels.snapshot),
  onRetrievalWorkspace: (listener) => subscribe(retrievalChannels.changed, listener),
  browseKnowledges: (after) => ipcRenderer.invoke(navigationChannels.knowledges, after),
  browseFiles: (knowledge, after) => ipcRenderer.invoke(navigationChannels.files, knowledge, after),
  browseSections: (knowledge, file, after) =>
    ipcRenderer.invoke(navigationChannels.sections, knowledge, file, after),
  readSection: (knowledge, file, id) =>
    ipcRenderer.invoke(navigationChannels.section, knowledge, file, id),
  getKnowledgeStats: (knowledge) => ipcRenderer.invoke(navigationChannels.stats, knowledge),
  getRuntimeSettings: () => ipcRenderer.invoke(backendChannels.runtimeSettings),
  updateRuntimeSettings: (changes, revision) =>
    ipcRenderer.invoke(backendChannels.updateRuntimeSettings, changes, revision),
  resetRuntimeSettings: (revision) =>
    ipcRenderer.invoke(backendChannels.resetRuntimeSettings, revision),
  getSystemSettings: () => ipcRenderer.invoke(backendChannels.systemSettings),
  updateSystemSettings: (changes, revision) =>
    ipcRenderer.invoke(backendChannels.updateSystemSettings, changes, revision),
  restartApplication: () => ipcRenderer.invoke(backendChannels.restartApplication),
  getAppearance: () => ipcRenderer.invoke(backendChannels.appearance),
  setAppearance: (value) => ipcRenderer.invoke(backendChannels.setAppearance, value),
  setThemeWeight: (weight) => ipcRenderer.invoke(backendChannels.setThemeWeight, weight),
  createTheme: (value, overwriteId) =>
    ipcRenderer.invoke(backendChannels.createTheme, value, overwriteId),
  deleteTheme: (id) => ipcRenderer.invoke(backendChannels.deleteTheme, id),
  onAppearanceChanged: (listener) => subscribe(backendChannels.appearanceChanged, listener),
  onFocusCommandPalette: (listener) => subscribe(backendChannels.focusCommandPalette, listener),
  onToggleStatusHistory: (listener) => subscribe(backendChannels.toggleStatusHistory, listener),
  getStatus: () => ipcRenderer.invoke(backendChannels.status),
  getStatusHistory: () => ipcRenderer.invoke(backendChannels.statusHistory),
  onStatusHistory: (listener) => subscribe(backendChannels.statusHistoryChanged, listener),
  getModelStatus: () => ipcRenderer.invoke(backendChannels.modelStatus),
  listOllamaModels: () => ipcRenderer.invoke(backendChannels.ollamaModels),
  getLiteLLMCatalog: () => ipcRenderer.invoke(backendChannels.liteLLMCatalog),
  configureModels: (pair) => ipcRenderer.invoke(backendChannels.configureModels, pair),
  onStatusChange: (listener) => subscribe(backendChannels.statusChanged, listener),
  openQuickAccess: (section, knowledge) =>
    ipcRenderer.invoke(backendChannels.openQuickAccess, section, knowledge),
  closeQuickAccess: () => ipcRenderer.invoke(backendChannels.closeQuickAccess),
  getQuickAccessRoute: () => ipcRenderer.invoke(backendChannels.quickAccessRoute),
  onQuickAccessRoute: (listener) => subscribe(backendChannels.quickAccessRouteChanged, listener),
  getQuickAccessTasks: () => ipcRenderer.invoke(backendChannels.quickAccessTasks),
  onQuickAccessTasks: (listener) => subscribe(backendChannels.quickAccessTasksChanged, listener),
  cancelQuickAccessTask: (section) =>
    ipcRenderer.invoke(backendChannels.cancelQuickAccessTask, section),
  listConversations: () => ipcRenderer.invoke(backendChannels.conversations),
  createConversation: (selections) =>
    ipcRenderer.invoke(backendChannels.createConversation, selections),
  setConversationPinned: (id, pinned) =>
    ipcRenderer.invoke(backendChannels.setConversationPinned, id, pinned),
  renameConversation: (id, title) =>
    ipcRenderer.invoke(backendChannels.renameConversation, id, title),
  deleteConversation: (id) => ipcRenderer.invoke(backendChannels.deleteConversation, id),
  listKnowledges: () => ipcRenderer.invoke(backendChannels.knowledges),
  updateKnowledgeSummary: (name, summary) =>
    ipcRenderer.invoke(backendChannels.updateKnowledgeSummary, name, summary),
  deleteKnowledge: (name) => ipcRenderer.invoke(backendChannels.deleteKnowledge, name),
  listKnowledgeFiles: (name) => ipcRenderer.invoke(backendChannels.knowledgeFiles, name),
  pickKnowledgeFiles: () => ipcRenderer.invoke(backendChannels.pickKnowledgeFiles),
  enqueueIngestion: (name, selectionIds, start) =>
    ipcRenderer.invoke(backendChannels.enqueueIngestion, name, selectionIds, start),
  getIngestionQueue: () => ipcRenderer.invoke(backendChannels.ingestionQueue),
  onIngestionQueue: (listener) => subscribe(backendChannels.ingestionQueueChanged, listener),
  startIngestionQueue: () => ipcRenderer.invoke(backendChannels.startIngestionQueue),
  pauseIngestionQueue: () => ipcRenderer.invoke(backendChannels.pauseIngestionQueue),
  cancelIngestionQueue: () => ipcRenderer.invoke(backendChannels.cancelIngestionQueue),
  clearIngestionHistory: (knowledge) =>
    ipcRenderer.invoke(backendChannels.clearIngestionHistory, knowledge),
  removeKnowledgeFile: (name, fileId) =>
    ipcRenderer.invoke(backendChannels.removeKnowledgeFile, name, fileId),
  createKnowledge: (name, summary) =>
    ipcRenderer.invoke(backendChannels.createKnowledge, name, summary)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
