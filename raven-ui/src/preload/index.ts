import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import { backendChannels, type BackendApi } from '../shared/backend'
import { navigationChannels } from '../shared/navigation'
import { retrievalChannels } from '../shared/retrieval'
import { evidenceChannels } from '../shared/evidence'
import { activityChannels } from '../shared/activities'
import { agentChannels } from '../shared/agent'
import { conversationAccessChannels } from '../shared/conversation-access'
import { profileChannels, type ProfileSnapshot } from '../shared/profiles'
import { generalChannels } from '../shared/general'
import type { TimelineRecencyUpdate } from '../shared/timeline'
import { packChannels } from '../shared/pack'
import { windowViewChannels } from '../shared/window-view'
import { keyboardShortcutChannel } from '../shared/keyboard-shortcuts'
import { nativeMenuChannels } from '../shared/title-bar-menu'
import { bootstrapChannels, type BootstrapApi } from '../shared/bootstrap'

function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const receive = (_event: IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, receive)
  return () => ipcRenderer.removeListener(channel, receive)
}

// Pin this renderer to its initial profile. Old pages cannot issue work against a
// newly selected profile while the workspace is being refreshed.
const isBootstrap = new URL(window.location.href).searchParams.get('bootstrap') === '1'
const rendererProfile = isBootstrap
  ? undefined
  : ipcRenderer.invoke(profileChannels.list).then((snapshot: ProfileSnapshot) => snapshot.activeId)
async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  if (channel === profileChannels.list) return ipcRenderer.invoke(channel)
  const profileId = await rendererProfile
  return ipcRenderer.invoke(channel, { profileId }, ...args)
}

// Custom APIs for renderer
const api: BackendApi = {
  getPackCatalog: () => invoke(packChannels.catalog),
  pickPackJson: () => invoke(packChannels.pickJson),
  exportPack: (selection) => invoke(packChannels.export, selection),
  previewPack: () => invoke(packChannels.preview),
  getPackConflicts: (token, profileId) => invoke(packChannels.conflicts, token, profileId),
  importPack: (input) => invoke(packChannels.import, input),
  discardPack: (token) => invoke(packChannels.discard, token),
  onPackChanged: (listener) => subscribe(packChannels.changed, listener),
  getGeneral: () => invoke(generalChannels.get),
  updateGeneral: (value) => invoke(generalChannels.update, value),
  onGeneralChanged: (listener) => subscribe(generalChannels.changed, listener),
  saveWorkspace: (value) => invoke(generalChannels.saveWorkspace, value),
  getTimeline: (id) => invoke(generalChannels.getTimeline, id),
  saveTimeline: (id, layout) => invoke(generalChannels.saveTimeline, id, layout),
  getTimelineRecency: () => invoke(generalChannels.getTimelineRecency),
  onTimelineRecencyChanged: (listener) =>
    subscribe(generalChannels.timelineRecencyChanged, (update: TimelineRecencyUpdate) => {
      void rendererProfile?.then(
        (profileId) => {
          if (update.profileId === profileId) listener(update)
        },
        () => undefined
      )
    }),
  onFlushTimelines: (listener) => subscribe(generalChannels.flushTimelines, listener),
  completeTimelineFlush: (token, error) =>
    ipcRenderer.send(generalChannels.timelinesFlushed, token, error),
  openStorageFolder: (location) => invoke(generalChannels.openFolder, location),
  getProfiles: () => invoke(profileChannels.list),
  getProfileResourceCounts: () => invoke(profileChannels.resourceCounts),
  createProfile: (name, copyRuntime) => invoke(profileChannels.create, name, copyRuntime),
  switchProfile: (id) => invoke(profileChannels.switch, id),
  renameProfile: (id, name) => invoke(profileChannels.rename, id, name),
  deleteProfile: (id) => invoke(profileChannels.delete, id),
  onProfilesChanged: (listener) => subscribe(profileChannels.changed, listener),
  getConversationAccess: (id) => invoke(conversationAccessChannels.check, id),
  onConversationAccessChanged: (listener) =>
    subscribe(conversationAccessChannels.changed, listener),
  sendAgentMessage: (id, query) => invoke(agentChannels.send, id, query),
  cancelAgentRun: (id) => invoke(agentChannels.cancel, id),
  getAgentRuns: () => invoke(agentChannels.snapshot),
  onAgentRun: (listener) => subscribe(agentChannels.changed, listener),
  getAgentHistory: (id, after) => invoke(agentChannels.history, id, after),
  countAgentTurns: (id) => invoke(agentChannels.countTurns, id),
  getAgentChain: (id, turn) => invoke(agentChannels.chain, id, turn),
  reconstructAgentSource: (tab, id, turn, key) =>
    invoke(agentChannels.reconstructSource, tab, id, turn, key),
  listActivities: (id, after, order, limit) =>
    invoke(activityChannels.list, id, after, order, limit),
  runActivity: (id, card, input) => invoke(activityChannels.run, id, card, input),
  cancelActivity: (id) => invoke(activityChannels.cancel, id),
  removeActivity: (conversationId, activityId, runId) =>
    invoke(activityChannels.remove, conversationId, activityId, runId),
  getActivityRuns: () => invoke(activityChannels.snapshot),
  onActivityRun: (listener) => subscribe(activityChannels.changed, listener),
  exportEvidence: (document) => invoke(evidenceChannels.save, document),
  openEvidence: () => invoke(evidenceChannels.open),
  retrieve: (tabId, input) => invoke(retrievalChannels.start, tabId, input),
  reconstruct: (tabId, references) => invoke(retrievalChannels.reconstruct, tabId, references),
  reconstructEvidence: (tabId, references) =>
    invoke(retrievalChannels.reconstructEvidence, tabId, references),
  cancelRetrieval: (tabId) => invoke(retrievalChannels.cancel, tabId),
  getRetrievalWorkspaces: () => invoke(retrievalChannels.snapshot),
  onRetrievalWorkspace: (listener) => subscribe(retrievalChannels.changed, listener),
  browseKnowledges: (after) => invoke(navigationChannels.knowledges, after),
  browseFiles: (knowledge, after) => invoke(navigationChannels.files, knowledge, after),
  browseSections: (knowledge, file, after) =>
    invoke(navigationChannels.sections, knowledge, file, after),
  readSection: (knowledge, file, id) => invoke(navigationChannels.section, knowledge, file, id),
  getKnowledgeStats: (knowledge) => invoke(navigationChannels.stats, knowledge),
  getRuntimeSettings: () => invoke(backendChannels.runtimeSettings),
  updateRuntimeSettings: (changes, revision) =>
    invoke(backendChannels.updateRuntimeSettings, changes, revision),
  resetRuntimeSettings: (revision) => invoke(backendChannels.resetRuntimeSettings, revision),
  getSystemSettings: () => invoke(backendChannels.systemSettings),
  updateSystemSettings: (changes, revision) =>
    invoke(backendChannels.updateSystemSettings, changes, revision),
  restartApplication: () => invoke(backendChannels.restartApplication),
  getAppearance: () => invoke(backendChannels.appearance),
  setAppearance: (value) => invoke(backendChannels.setAppearance, value),
  toggleThemeMode: () => invoke(backendChannels.toggleThemeMode),
  setThemeWeight: (weight) => invoke(backendChannels.setThemeWeight, weight),
  createTheme: (value, overwriteId) => invoke(backendChannels.createTheme, value, overwriteId),
  deleteTheme: (id) => invoke(backendChannels.deleteTheme, id),
  onAppearanceChanged: (listener) => subscribe(backendChannels.appearanceChanged, listener),
  onFocusCommandPalette: (listener) => subscribe(backendChannels.focusCommandPalette, listener),
  onToggleStatusHistory: (listener) => subscribe(backendChannels.toggleStatusHistory, listener),
  onKeyboardShortcut: (listener) => subscribe(keyboardShortcutChannel, listener),
  updateNativeMenu: (menu, groups) => ipcRenderer.invoke(nativeMenuChannels.update, menu, groups),
  onNativeMenuSelected: (listener) => subscribe(nativeMenuChannels.selected, listener),
  getStatus: () => invoke(backendChannels.status),
  getStatusHistory: () => invoke(backendChannels.statusHistory),
  onStatusHistory: (listener) => subscribe(backendChannels.statusHistoryChanged, listener),
  getModelStatus: () => invoke(backendChannels.modelStatus),
  listOllamaModels: () => invoke(backendChannels.ollamaModels),
  getOllamaModelCapabilities: (model) => invoke(backendChannels.ollamaCapabilities, model),
  getOllamaModelDefaults: (model) => invoke(backendChannels.ollamaDefaults, model),
  getLiteLLMCatalog: () => invoke(backendChannels.liteLLMCatalog),
  configureModels: (pair) => invoke(backendChannels.configureModels, pair),
  onStatusChange: (listener) => subscribe(backendChannels.statusChanged, listener),
  openQuickAccess: (section, knowledge) =>
    invoke(backendChannels.openQuickAccess, section, knowledge),
  closeWindow: () => ipcRenderer.invoke(backendChannels.closeWindow),
  getLegalText: (document) => ipcRenderer.invoke(backendChannels.legalText, document),
  changeWindowView: (action) => ipcRenderer.invoke(windowViewChannels.change, action),
  getWindowFullScreen: () => ipcRenderer.invoke(windowViewChannels.fullScreen),
  onWindowFullScreenChanged: (listener) =>
    subscribe(windowViewChannels.fullScreenChanged, listener),
  readClipboardText: () => ipcRenderer.invoke(backendChannels.clipboardText),
  writeClipboardText: (text) => ipcRenderer.invoke(backendChannels.clipboardText, text),
  closeQuickAccess: () => ipcRenderer.invoke(backendChannels.closeQuickAccess),
  getQuickAccessRoute: () => invoke(backendChannels.quickAccessRoute),
  onQuickAccessRoute: (listener) => subscribe(backendChannels.quickAccessRouteChanged, listener),
  getQuickAccessTasks: () => invoke(backendChannels.quickAccessTasks),
  onQuickAccessTasks: (listener) => subscribe(backendChannels.quickAccessTasksChanged, listener),
  cancelQuickAccessTask: (section) => invoke(backendChannels.cancelQuickAccessTask, section),
  listConversations: () => invoke(backendChannels.conversations),
  getConversation: (id) => invoke(backendChannels.conversation, id),
  listSidebarConversations: (after) => invoke(backendChannels.sidebarConversations, after),
  onConversationEdited: (listener) => subscribe(backendChannels.conversationEdited, listener),
  createConversation: (selections) => invoke(backendChannels.createConversation, selections),
  setConversationPinned: (id, pinned) => invoke(backendChannels.setConversationPinned, id, pinned),
  renameConversation: (id, title) => invoke(backendChannels.renameConversation, id, title),
  deleteConversation: (id) => invoke(backendChannels.deleteConversation, id),
  listKnowledges: () => invoke(backendChannels.knowledges),
  onKnowledgesChanged: (listener) => subscribe(backendChannels.knowledgesChanged, listener),
  updateKnowledgeSummary: (name, summary) =>
    invoke(backendChannels.updateKnowledgeSummary, name, summary),
  deleteKnowledge: (name) => invoke(backendChannels.deleteKnowledge, name),
  listKnowledgeFiles: (name) => invoke(backendChannels.knowledgeFiles, name),
  pickKnowledgeFiles: () => invoke(backendChannels.pickKnowledgeFiles),
  enqueueIngestion: (name, selectionIds, start) =>
    invoke(backendChannels.enqueueIngestion, name, selectionIds, start),
  getIngestionQueue: () => invoke(backendChannels.ingestionQueue),
  onIngestionQueue: (listener) => subscribe(backendChannels.ingestionQueueChanged, listener),
  startIngestionQueue: () => invoke(backendChannels.startIngestionQueue),
  pauseIngestionQueue: () => invoke(backendChannels.pauseIngestionQueue),
  cancelIngestionQueue: () => invoke(backendChannels.cancelIngestionQueue),
  clearIngestionHistory: (knowledge) => invoke(backendChannels.clearIngestionHistory, knowledge),
  removeKnowledgeFile: (name, fileId) => invoke(backendChannels.removeKnowledgeFile, name, fileId),
  createKnowledge: (name, summary) => invoke(backendChannels.createKnowledge, name, summary)
}

const bootstrap: BootstrapApi = {
  getState: () => ipcRenderer.invoke(bootstrapChannels.get),
  onChange: (listener) => subscribe(bootstrapChannels.changed, listener),
  retry: () => ipcRenderer.invoke(bootstrapChannels.retry)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    if (isBootstrap) contextBridge.exposeInMainWorld('bootstrap', bootstrap)
    else {
      contextBridge.exposeInMainWorld('electron', electronAPI)
      contextBridge.exposeInMainWorld('api', api)
    }
  } catch (error) {
    console.error(error)
  }
} else if (isBootstrap) {
  Object.assign(window, { bootstrap })
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
