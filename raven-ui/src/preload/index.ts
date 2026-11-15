import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { backendChannels, type BackendApi, type BackendStatus } from '../shared/backend'

// Custom APIs for renderer
const api: BackendApi = {
  getStatus: () => ipcRenderer.invoke(backendChannels.status),
  getModelStatus: () => ipcRenderer.invoke(backendChannels.modelStatus),
  listOllamaModels: () => ipcRenderer.invoke(backendChannels.ollamaModels),
  configureModels: (pair) => ipcRenderer.invoke(backendChannels.configureModels, pair),
  onStatusChange: (listener) => {
    const receive = (_event: IpcRendererEvent, status: BackendStatus): void => listener(status)
    ipcRenderer.on(backendChannels.statusChanged, receive)
    return () => ipcRenderer.removeListener(backendChannels.statusChanged, receive)
  },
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
