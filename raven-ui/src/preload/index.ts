import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { backendChannels, type BackendApi } from '../shared/backend'

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const receive = (_event: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, receive)
  return () => ipcRenderer.removeListener(channel, receive)
}

// Custom APIs for renderer
const api: BackendApi = {
  getStatus: () => ipcRenderer.invoke(backendChannels.status),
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
  createConversation: (knowledgeName) =>
    ipcRenderer.invoke(backendChannels.createConversation, knowledgeName),
  setConversationPinned: (id, pinned) =>
    ipcRenderer.invoke(backendChannels.setConversationPinned, id, pinned),
  renameConversation: (id, title) =>
    ipcRenderer.invoke(backendChannels.renameConversation, id, title),
  deleteConversation: (id) => ipcRenderer.invoke(backendChannels.deleteConversation, id),
  listKnowledges: () => ipcRenderer.invoke(backendChannels.knowledges),
  listKnowledgeFiles: (name) => ipcRenderer.invoke(backendChannels.knowledgeFiles, name),
  pickKnowledgeFile: () => ipcRenderer.invoke(backendChannels.pickKnowledgeFile),
  ingestKnowledgeFile: (name, selectionId) =>
    ipcRenderer.invoke(backendChannels.ingestKnowledgeFile, name, selectionId),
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
