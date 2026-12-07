import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  shell,
  type IpcMainInvokeEvent
} from 'electron'
import { randomUUID } from 'node:crypto'
import { openAsBlob } from 'node:fs'
import { basename, dirname } from 'node:path'
import { registerPackIpc } from '../pack'
import { setTimeout as delay } from 'node:timers/promises'
import {
  backendChannels,
  type Conversation,
  type Knowledge,
  type KnowledgeFile,
  type LiteLLMCatalog,
  type ModelSpecInput,
  type ModelStatus,
  type QuickAccessRoute,
  type QuickAccessSection
} from '../../shared/backend'
import type { RavenProcess } from './process'
import { toLiteLLMOptions, toOllamaOptions } from '../../shared/modelOptions'
import { createQuickAccessTasks } from './quick-access-tasks'
import { readOperationEvents } from './operation-events'
import { createIngestionQueue } from './ingestion-queue'
import type { createStatusHistory } from './status-history'
import type { createAppearancePreferences } from '../appearance'
import type { createTimelineStore } from '../timeline'
import { defaultProfileId, profileChannels, type ProfileSnapshot } from '../../shared/profiles'
import type { createProfiles } from '../profiles'
import { readProfileResourceCounts } from '../profile-resource-counts'
import { registerNavigationIpc } from './navigation'
import { createAgentHistory } from './agent-history'
import type { PageOrder } from '../../shared/pagination'
import { createRetrievalTasks } from './retrieval-tasks'
import { retrievalChannels } from '../../shared/retrieval'
import { validateEvidence, validateRetrievalInput } from '../../shared/retrieval-input'
import { registerEvidenceFiles } from './evidence-files'
import { createActivityTasks } from './activity-tasks'
import { createAgentTasks } from './agent-tasks'
import { createAgentInspection } from './agent-inspection'
import { agentChannels } from '../../shared/agent'
import { createConversationAccess } from './conversation-access'
import { conversationAccessChannels } from '../../shared/conversation-access'
import { taskIsActive } from '../../shared/backend'
import { parseOllamaModelDefaults } from '../../shared/model-defaults'
import {
  activityChannels,
  activityCursor,
  activityIdentifier,
  activityTools,
  validateActivityInput
} from '../../shared/activities'

const operationStatusTimeout = 60_000

export function registerBackendIpc(
  server: RavenProcess,
  rendererUrl: string,
  quickAccess: {
    open: (section?: QuickAccessSection, knowledge?: string) => void
    reset?: () => void
    route: () => QuickAccessRoute
  },
  history: ReturnType<typeof createStatusHistory>,
  appearance: ReturnType<typeof createAppearancePreferences>,
  profiles: ReturnType<typeof createProfiles>,
  timelines: ReturnType<typeof createTimelineStore>,
  storageRoot?: string
): void {
  const userId = profiles.activeId()
  let runningIpc = 0
  let retired = false
  let maintenance: 'pack' | 'profile' | undefined
  const registeredChannels: string[] = []
  const quickAccessUrl = new URL(rendererUrl)
  quickAccessUrl.hash = 'quick-access'
  let submittedModels: ModelStatus['models'] | undefined
  let confirmedModels: ModelStatus['models'] | undefined
  function handle(channel: string, handler: (...args: unknown[]) => unknown): void {
    registeredChannels.push(channel)
    ipcMain.handle(channel, async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (
        !window ||
        event.senderFrame !== event.sender.mainFrame ||
        (event.senderFrame.url !== rendererUrl && event.senderFrame.url !== quickAccessUrl.href)
      ) {
        throw new Error('This page cannot access the RAVEN backend.')
      }
      if (retired) throw new Error('The active profile changed. Wait for the workspace to refresh.')
      if (
        maintenance &&
        ![
          backendChannels.status,
          backendChannels.statusHistory,
          backendChannels.quickAccessTasks,
          backendChannels.ingestionQueue,
          profileChannels.list
        ].includes(channel as never)
      )
        throw new Error(
          `A ${maintenance === 'pack' ? 'pack operation' : 'profile deletion'} is in progress. Wait for it to finish.`
        )
      if (channel !== profileChannels.list) {
        const context = args.shift() as { profileId?: unknown } | undefined
        if (context?.profileId !== userId)
          throw new Error('The active profile changed. Wait for the workspace to refresh.')
      }
      // These reads use only persisted resource metadata and can finish during a profile switch.
      if (channel === profileChannels.resourceCounts) return handler(...args)
      runningIpc++
      try {
        return await handler(...args)
      } finally {
        runningIpc--
      }
    })
  }

  registerEvidenceFiles(handle)
  const tasks = createQuickAccessTasks(
    (id) => request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    (snapshot) => {
      if (retired) return
      history.recordTasks(snapshot)
      if (snapshot.ingestion) ingestionQueue.update(snapshot.ingestion)
      const status = snapshot.models?.status
      if (status === 'completed' && submittedModels) {
        confirmedModels = submittedModels
        submittedModels = undefined
      } else if (status === 'failed' || status === 'cancelled') {
        submittedModels = undefined
      }
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send(backendChannels.quickAccessTasksChanged, snapshot)
      }
    },
    (id, cursor, signal, onEvent) => {
      const connection = server.connection
      if (!connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(
        connection,
        id,
        cursor,
        AbortSignal.any([signal, server.requestSignal]),
        onEvent,
        undefined,
        userId
      )
    }
  )
  const ingestionQueue = createIngestionQueue({
    run: (item) =>
      tasks.run(
        'ingestion',
        async () => {
          const body = new FormData()
          body.set('file', await openAsBlob(item.sourcePath), basename(item.sourcePath))
          return request<{ operation_id: string }>(knowledgeFilesPath(item.knowledge), {
            method: 'POST',
            body
          })
        },
        { knowledge: item.knowledge, sourcePath: item.sourcePath }
      ),
    cancel: () => tasks.cancel('ingestion'),
    publish: (snapshot) => {
      if (retired) return
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send(backendChannels.ingestionQueueChanged, snapshot)
      }
    }
  })
  handle(backendChannels.openQuickAccess, (section, knowledge) => {
    if (
      section !== undefined &&
      section !== 'models' &&
      section !== 'ingestion' &&
      section !== 'themes' &&
      section !== 'general' &&
      section !== 'configuration'
    ) {
      throw new Error('Unknown Quick Access section.')
    }
    if (knowledge !== undefined) knowledgeFilesPath(knowledge)
    quickAccess.open(section, typeof knowledge === 'string' ? knowledge : undefined)
  })
  handle(backendChannels.quickAccessRoute, quickAccess.route)
  handle(backendChannels.quickAccessTasks, tasks.snapshot)
  handle(backendChannels.cancelQuickAccessTask, (section) => {
    if (section !== 'models') throw new Error('Unknown task.')
    return tasks.cancel(section)
  })

  async function request<T>(
    path: string,
    mutation?: { method: 'POST' | 'PATCH' | 'DELETE'; body?: object },
    timeout?: number
  ): Promise<T> {
    if (retired) throw new Error('The active profile changed.')
    const connection = server.connection
    if (!connection) throw new Error('The RAVEN backend is unavailable.')
    const multipart = mutation?.body instanceof FormData ? mutation.body : undefined
    const headers = new Headers({
      Authorization: `Bearer ${connection.token}`,
      'X-Raven-User-ID': userId
    })
    if (mutation?.body && !multipart) headers.set('Content-Type', 'application/json')
    const response = await fetch(`${connection.baseUrl}${path}`, {
      method: mutation?.method ?? 'GET',
      headers,
      body: multipart ?? (mutation?.body ? JSON.stringify(mutation.body) : undefined),
      redirect: 'error',
      signal: AbortSignal.any([
        server.requestSignal,
        AbortSignal.timeout(timeout ?? (multipart ? 120_000 : 15_000))
      ])
    })
    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      const error = new Error(
        payload?.error?.message ??
          (typeof payload?.detail === 'string' ? payload.detail : undefined) ??
          `RAVEN returned HTTP ${response.status}.`
      )
      throw Object.assign(error, { status: response.status })
    }
    return response.json() as Promise<T>
  }

  async function list<T>(
    path: string,
    cursorParam: string,
    order: PageOrder = 'asc'
  ): Promise<T[]> {
    const items: T[] = []
    let cursor: string | null = null
    do {
      const query = new URLSearchParams({ order })
      if (cursor) query.set(cursorParam, cursor)
      const page: { items: T[]; next_cursor: string | null } = await request(`${path}?${query}`)
      items.push(...page.items)
      cursor = page.next_cursor
    } while (cursor)
    return items
  }

  const conversationAccess = createConversationAccess({
    conversation: (id) => request(`/conversations/${encodeURIComponent(id)}`),
    knowledges: () => list('/knowledges', 'after_name'),
    files: (name) => list(knowledgeFilesPath(name), 'after_file_id')
  })
  handle(conversationAccessChannels.check, (id) => conversationAccess.check(activityIdentifier(id)))
  function scopeChanged(): void {
    if (retired) return
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send(conversationAccessChannels.changed)
  }
  const pendingEdits = new Map<string, { again: boolean; promise: Promise<void> }>()
  const completedTimelineWork = new Set<string>()
  timelines.setRecencyListener(async ({ profileId, conversationId }) => {
    if (retired || profileId !== userId) return
    const previous = pendingEdits.get(conversationId)
    if (previous) {
      previous.again = true
      return previous.promise
    }
    async function send(): Promise<void> {
      do {
        pending.again = false
        await request<Conversation>(
          `/conversations/${activityIdentifier(conversationId)}/mark-edited`,
          { method: 'PATCH' },
          5_000
        )
      } while (pending.again && !retired)
      if (retired) return
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(backendChannels.conversationEdited)
    }
    const pending = {
      again: false,
      promise: Promise.resolve()
        .then(send)
        .finally(() => pendingEdits.delete(conversationId))
    }
    pendingEdits.set(conversationId, pending)
    return pending.promise
  })
  function recordTimelineWork(conversationId: string, runId: string): void {
    if (completedTimelineWork.has(runId)) return
    completedTimelineWork.add(runId)
    void timelines.touchRecency(userId, conversationId).catch((error) => {
      console.error('Could not record conversation recency:', error)
    })
  }
  const activityTasks = createActivityTasks({
    remove: (conversationId, id) =>
      request(
        `/conversations/${encodeURIComponent(conversationId)}/activities/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    submit: (path, body) => request(path, { method: 'POST', body }),
    status: (id) =>
      request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    cancel: (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    lifetime: () => server.requestSignal,
    events: (id, cursor, signal, onEvent, onPayload) => {
      if (!server.connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload, userId)
    },
    publish: (run) => {
      if (retired) return
      if (run.status === 'completed' && !run.removed) recordTimelineWork(run.conversationId, run.id)
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(activityChannels.changed, run)
      if (run.id && run.startedAt)
        history.record({
          id: run.id,
          kind: 'activity',
          label: `Activity - ${activityTools[run.input.kind].label}`,
          startedAt: run.startedAt,
          status: run.status,
          events: run.events ?? [],
          error: run.error,
          eventsUnavailable: run.eventsUnavailable
        })
    }
  })
  handle(activityChannels.list, (id, after, order = 'asc', limit = 50) => {
    if (order !== 'asc' && order !== 'desc') throw new Error('Invalid activity order.')
    if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 199)
      throw new Error('Invalid activity page size.')
    const query = new URLSearchParams({
      order,
      after_sequence: String(activityCursor(after)),
      limit: String(limit)
    })
    return request(`/conversations/${activityIdentifier(id)}/activities?${query}`)
  })
  handle(activityChannels.snapshot, activityTasks.snapshot)
  const agentTasks = createAgentTasks({
    request: (path, mutation) => request(path, mutation, operationStatusTimeout),
    lifetime: () => server.requestSignal,
    activityBusy: (id) =>
      activityTasks.snapshot().some((run) => run.conversationId === id && taskIsActive(run)),
    events: (id, cursor, signal, onEvent, onPayload) => {
      if (!server.connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload, userId)
    },
    publish: (run) => {
      if (retired) return
      if (run.status === 'completed') recordTimelineWork(run.conversationId, run.id)
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(agentChannels.changed, run)
      history.record({
        id: run.id,
        kind: 'agent',
        label: `Agent - ${run.query}`,
        startedAt: run.startedAt!,
        status: run.status,
        events: run.events ?? [],
        error: run.error
      })
    }
  })
  handle(agentChannels.send, async (id, query) => {
    if (typeof query !== 'string') throw new Error('Enter a message.')
    await conversationAccess.ensureWritable(activityIdentifier(id))
    return agentTasks.send(activityIdentifier(id), query)
  })
  handle(agentChannels.cancel, (id) => agentTasks.cancel(activityIdentifier(id)))
  const agentHistory = createAgentHistory(request)
  handle(agentChannels.history, (id, after) =>
    agentHistory.page(activityIdentifier(id), activityCursor(after))
  )
  handle(agentChannels.countTurns, (id) => agentHistory.count(activityIdentifier(id)))
  const agentInspection = createAgentInspection(request)
  handle(agentChannels.chain, (id, turn) =>
    agentInspection.chain(activityIdentifier(id), activityIdentifier(turn))
  )
  handle(agentChannels.snapshot, agentTasks.snapshot)
  handle(activityChannels.run, async (id, card, input) => {
    await conversationAccess.ensureWritable(activityIdentifier(id))
    if (agentTasks.busy(activityIdentifier(id)))
      throw new Error('Wait for the agent turn to finish.')
    return activityTasks.run(
      activityIdentifier(id),
      activityIdentifier(card),
      validateActivityInput(input)
    )
  })
  handle(activityChannels.cancel, (id) => activityTasks.cancel(activityIdentifier(id)))
  handle(activityChannels.remove, async (conversationId, activityId, runId) => {
    const id = activityIdentifier(conversationId)
    if (agentTasks.busy(id))
      throw new Error('Activities cannot be removed while an agent turn is running.')
    await conversationAccess.ensureWritable(activityIdentifier(conversationId))
    if (agentTasks.busy(id))
      throw new Error('Activities cannot be removed while an agent turn is running.')
    return activityTasks.remove(
      activityIdentifier(conversationId),
      activityId === undefined ? undefined : activityIdentifier(activityId),
      runId === undefined ? undefined : activityIdentifier(runId)
    )
  })
  const retrievalTasks = createRetrievalTasks({
    submit: (path, body) => request(path, { method: 'POST', body }),
    status: (id) =>
      request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    cancel: (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    events: (id, cursor, signal, onEvent, onPayload) => {
      if (!server.connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload, userId)
    },
    lifetime: () => server.requestSignal,
    publish: (workspace) => {
      if (retired) return
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(retrievalChannels.changed, workspace)
      for (const task of [workspace.retrieval, workspace.reconstruction]) {
        if (!task?.id || !task.startedAt) continue
        history.record({
          id: task.id,
          kind: task.kind,
          label:
            task.kind === 'retrieval' ? `Retrieval - ${task.input?.query ?? ''}` : 'Reconstruction',
          startedAt: task.startedAt,
          status: task.status,
          events: task.events ?? [],
          error: task.error,
          eventsUnavailable: task.eventsUnavailable
        })
      }
    }
  })
  function workspaceId(value: unknown): string {
    if (typeof value !== 'string' || !/^[\w-]{1,100}$/.test(value))
      throw new Error('Choose a valid workspace tab.')
    return value
  }
  handle(retrievalChannels.snapshot, retrievalTasks.snapshot)
  handle(retrievalChannels.start, (tabId, input) =>
    retrievalTasks.retrieve(workspaceId(tabId), validateRetrievalInput(input))
  )
  handle(retrievalChannels.reconstruct, (tabId, references) =>
    retrievalTasks.reconstruct(workspaceId(tabId), validateEvidence(references))
  )
  handle(retrievalChannels.reconstructEvidence, (tabId, references) =>
    retrievalTasks.reconstructEvidence(workspaceId(tabId), validateEvidence(references))
  )
  handle(agentChannels.reconstructSource, async (tabId, id, turn, key) => {
    if (typeof key !== 'string' || key.length > 4096)
      throw new Error('Choose a file from the agent turn.')
    const references = await agentInspection.sourceReferences(
      activityIdentifier(id),
      activityIdentifier(turn),
      key
    )
    return retrievalTasks.reconstructEvidence(workspaceId(tabId), references)
  })
  handle(retrievalChannels.cancel, (tabId) => retrievalTasks.cancel(workspaceId(tabId)))
  function profileSwitchBlockedReason(): string | undefined {
    if (maintenance)
      return `Wait for the ${maintenance === 'pack' ? 'pack operation' : 'profile deletion'} to finish.`
    if (
      Object.values(tasks.snapshot()).some(taskIsActive) ||
      activityTasks.snapshot().some(taskIsActive) ||
      agentTasks.snapshot().some(taskIsActive) ||
      retrievalTasks.snapshot().some((workspace) => retrievalTasks.busy(workspace.tabId)) ||
      ingestionQueue
        .snapshot()
        .items.some((item) => item.status === 'pending' || item.status === 'running')
    )
      return 'Finish or cancel running work and queued ingestion items before switching profiles.'
    if (runningIpc > 1) return 'Wait for current requests to finish before switching profiles.'
    return undefined
  }
  registerPackIpc(handle, {
    server,
    profiles,
    appearance,
    timelines,
    storageRoot: storageRoot ?? dirname(server.storage.home),
    blocked: profileSwitchBlockedReason,
    maintain: async (action) => {
      if (maintenance) throw new Error('A pack operation is already running.')
      maintenance = 'pack'
      try {
        return await action()
      } finally {
        maintenance = undefined
      }
    }
  })
  handle(profileChannels.list, () => ({
    ...profiles.snapshot(),
    switchBlockedReason: profileSwitchBlockedReason()
  }))
  handle(profileChannels.resourceCounts, () =>
    readProfileResourceCounts(server.storage.home, profiles.snapshot().profiles)
  )
  function publishProfiles(): ProfileSnapshot {
    const snapshot = profiles.snapshot()
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send(profileChannels.changed, snapshot)
    return snapshot
  }
  function refreshProfileWorkspace(): void {
    retired = true
    for (const channel of registeredChannels) ipcMain.removeHandler(channel)
    history.selectProfile(profiles.activeId())
    history.recordStartup(server.status)
    quickAccess.reset?.()
    registerBackendIpc(
      server,
      rendererUrl,
      quickAccess,
      history,
      appearance,
      profiles,
      timelines,
      storageRoot
    )
    for (const window of BrowserWindow.getAllWindows()) {
      if (window.webContents.getURL() === rendererUrl) window.webContents.reload()
    }
  }
  handle(profileChannels.create, (name, copyRuntime) => {
    profiles.create(name, copyRuntime)
    return publishProfiles()
  })
  handle(profileChannels.rename, (id, name) => {
    profiles.rename(id, name)
    return publishProfiles()
  })
  handle(profileChannels.switch, (id) => {
    if (id === userId) return
    const blocked = profileSwitchBlockedReason()
    if (blocked) throw new Error(blocked)
    profiles.select(id)
    refreshProfileWorkspace()
  })
  handle(profileChannels.delete, async (id) => {
    if (id === defaultProfileId)
      throw new Error('The default profile cannot be renamed or deleted.')
    if (!profiles.snapshot().profiles.some((profile) => profile.id === id))
      throw new Error('Choose an existing profile.')
    const blocked = profileSwitchBlockedReason()
    if (blocked) throw new Error(blocked.replace('switching profiles', 'deleting a profile'))
    if (!server.connection) throw new Error('Wait for RAVEN to connect before deleting a profile.')
    maintenance = 'profile'
    let switched = false
    try {
      if (id === userId) {
        profiles.select(defaultProfileId)
        switched = true
      }
      await server.offline(() => profiles.remove(id, (directory) => shell.trashItem(directory)))
      return publishProfiles()
    } catch (error) {
      if (switched)
        await dialog.showMessageBox({
          type: 'error',
          title: 'Could not delete profile',
          message: 'Could not finish deleting the profile.',
          detail: `${error instanceof Error ? error.message : String(error)}\n\nDefault is now the active profile.`
        })
      throw error
    } finally {
      maintenance = undefined
      if (switched) refreshProfileWorkspace()
    }
  })
  registerNavigationIpc(handle, request)
  handle(backendChannels.appearance, appearance.get)
  handle(backendChannels.setAppearance, appearance.set)
  handle(backendChannels.toggleThemeMode, () =>
    appearance.toggleMode(nativeTheme.shouldUseDarkColors)
  )
  handle(backendChannels.setThemeWeight, appearance.setWeight)
  handle(backendChannels.createTheme, appearance.createTheme)
  handle(backendChannels.deleteTheme, appearance.deleteTheme)
  handle(backendChannels.status, () => server.status)
  handle(backendChannels.runtimeSettings, () => request('/runtime/settings'))
  handle(backendChannels.updateRuntimeSettings, (changes, revision) =>
    request('/runtime/settings', {
      method: 'PATCH',
      body: { ...(changes as object), expected_revision: revision }
    })
  )
  handle(backendChannels.resetRuntimeSettings, (revision) =>
    request('/runtime/settings/reset', { method: 'POST', body: { expected_revision: revision } })
  )
  handle(backendChannels.systemSettings, () => request('/desktop/system-settings'))
  handle(backendChannels.updateSystemSettings, (changes, revision) =>
    request('/desktop/system-settings', {
      method: 'PATCH',
      body: { changes, expected_revision: revision }
    })
  )
  handle(backendChannels.restartApplication, async () => {
    const active = Object.values(tasks.snapshot()).some((task) =>
      ['starting', 'queued', 'running'].includes(task.status)
    )
    const pending =
      ingestionQueue.snapshot().items.some((item) => item.status === 'pending') ||
      retrievalTasks.snapshot().some((workspace) => retrievalTasks.busy(workspace.tabId))
    const { response } = await dialog.showMessageBox({
      type: 'question',
      title: 'Restart Raven',
      message: 'Restart Raven to apply system settings?',
      detail:
        active || pending
          ? 'Work is running or queued. Restarting stops active work and clears the ingestion queue.'
          : 'The app will reopen. Model configuration and the session history will be cleared.',
      buttons: ['Cancel', 'Restart Raven'],
      defaultId: 0,
      cancelId: 0
    })
    if (response === 1) {
      app.relaunch()
      app.quit()
    }
  })
  handle(backendChannels.statusHistory, history.snapshot)
  handle(backendChannels.modelStatus, async () => {
    const runtime = await request<ModelStatus>('/runtime')
    if (!tasks.snapshot().models) {
      if (runtime.models_loaded) confirmedModels = runtime.models
      return runtime
    }

    // RAVEN can publish the adapters before configuration finishes preloading them.
    const matchesConfirmed = (['llm', 'embedding'] as const).every((role) => {
      const current = runtime.models[role]
      const confirmed = confirmedModels?.[role]
      return (
        current &&
        confirmed &&
        current.provider === confirmed.provider &&
        current.model === confirmed.model
      )
    })
    return runtime.models_loaded && matchesConfirmed
      ? runtime
      : { models_loaded: false, models: { llm: null, embedding: null } }
  })
  handle(backendChannels.liteLLMCatalog, () => request<LiteLLMCatalog>('/desktop/litellm-catalog'))
  handle(backendChannels.ollamaModels, async () => {
    const { items } = await request<{ items: { model: string | null }[] }>(
      '/providers/ollama/models'
    )
    return [...new Set(items.flatMap(({ model }) => (model ? [model] : [])))].sort()
  })
  async function ollamaCapabilities(model: unknown): Promise<string[]> {
    if (typeof model !== 'string' || !model.trim()) throw new Error('Choose an Ollama model.')
    const result = await request<{ capabilities: string[] }>('/providers/ollama/models/inspect', {
      method: 'POST',
      body: { model }
    })
    return Array.isArray(result.capabilities) ? result.capabilities : []
  }
  handle(backendChannels.ollamaCapabilities, ollamaCapabilities)
  handle(backendChannels.ollamaDefaults, async (model) => {
    if (typeof model !== 'string' || !model.trim()) throw new Error('Choose an Ollama model.')
    return parseOllamaModelDefaults(
      await request<{ parameters?: unknown; model_info?: unknown }>(
        '/providers/ollama/models/inspect',
        { method: 'POST', body: { model } }
      )
    )
  })
  handle(backendChannels.configureModels, (pair) =>
    tasks.run('models', async () => {
      if (!pair || typeof pair !== 'object' || !('llm' in pair) || !('embedding' in pair)) {
        throw new Error('Choose a language model and an embedding model.')
      }
      function validateSpec(value: unknown): ModelSpecInput {
        if (!value || typeof value !== 'object') throw new Error('Choose both models.')
        const spec = value as Partial<ModelSpecInput>
        const provider = typeof spec.provider === 'string' ? spec.provider.trim().toLowerCase() : ''
        const model = typeof spec.model === 'string' ? spec.model.trim() : ''
        if (!/^[a-z0-9_-]+$/.test(provider) || !model) {
          throw new Error('Enter a provider and model for both roles.')
        }
        if (provider === 'ollama') return { provider, model, options: spec.options }
        const { apiKey, apiKeyRef, options } = spec
        if (
          (apiKey !== undefined &&
            (typeof apiKey !== 'string' || !apiKey || apiKey.includes('\0'))) ||
          (apiKeyRef !== undefined &&
            (typeof apiKeyRef !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyRef))) ||
          (apiKey && apiKeyRef)
        ) {
          throw new Error('Enter an API key or a valid environment variable name.')
        }
        return { provider, model, apiKey, apiKeyRef, options, apiBase: spec.apiBase }
      }
      const llm = validateSpec(pair.llm)
      const embedding = validateSpec(pair.embedding)
      for (const [role, spec] of [
        ['llm', llm],
        ['embedding', embedding]
      ] as const) {
        if (spec.provider !== 'ollama') continue
        const capabilities = await ollamaCapabilities(spec.model).catch((): string[] => [])
        if (
          capabilities.length &&
          !capabilities.includes(role === 'llm' ? 'completion' : 'embedding')
        )
          throw new Error(
            `“${spec.model}” does not support ${role === 'llm' ? 'language generation. Choose a language model for the LLM field' : 'embeddings. Choose an embedding model for the embedding field'}.`
          )
      }
      const modelOptions = (
        role: 'llm' | 'embedding',
        spec: ModelSpecInput
      ): Record<string, unknown> =>
        spec.provider === 'ollama'
          ? toOllamaOptions(role, spec.options)
          : toLiteLLMOptions(role, spec.options, spec.apiBase)
      const llmOptions = modelOptions('llm', llm)
      const embeddingOptions = modelOptions('embedding', embedding)
      const [llmRef, embeddingRef] = await Promise.all(
        [llm, embedding].map((spec) =>
          spec.apiKey ? server.addSessionCredential(spec.apiKey) : spec.apiKeyRef
        )
      )
      submittedModels = {
        llm: { provider: llm.provider, model: llm.model },
        embedding: { provider: embedding.provider, model: embedding.model }
      }
      return request<{ operation_id: string }>('/provider/models/configure', {
        method: 'POST',
        body: {
          llm: {
            provider: llm.provider,
            role: 'llm',
            model: llm.model,
            api_key_ref: llmRef,
            options: llmOptions
          },
          embedding: {
            provider: embedding.provider,
            role: 'embedding',
            model: embedding.model,
            api_key_ref: embeddingRef,
            options: embeddingOptions
          }
        }
      })
    })
  )
  handle(backendChannels.conversations, () =>
    list<Conversation>('/conversations', 'after_conversation_id', 'desc')
  )
  handle(backendChannels.conversation, async (id) => {
    try {
      return await request<Conversation>(`/conversations/${activityIdentifier(id)}`)
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 404) return null
      throw error
    }
  })
  handle(backendChannels.sidebarConversations, (after) => {
    const query = new URLSearchParams()
    if (after !== undefined) query.set('after_conversation_id', activityIdentifier(after))
    return request(`/desktop/conversations?${query}`)
  })
  handle(backendChannels.knowledges, () => list<Knowledge>('/knowledges', 'after_name'))
  function knowledgesChanged(): void {
    if (retired) return
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send(backendChannels.knowledgesChanged)
  }
  function knowledgeFilesPath(name: unknown): string {
    if (typeof name !== 'string' || !name.trim() || name === '.' || name === '..') {
      throw new Error('Choose a valid knowledge.')
    }
    return `/knowledges/${encodeURIComponent(name)}/files`
  }
  handle(backendChannels.knowledgeFiles, (name) =>
    list<KnowledgeFile>(knowledgeFilesPath(name), 'after_file_id')
  )
  const selectedFiles = new Map<string, string>()
  handle(backendChannels.pickKnowledgeFiles, async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Choose documents to ingest',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Documents', extensions: ['txt', 'md', 'docx', 'pdf'] }]
    }
    const owner = BrowserWindow.getFocusedWindow()
    const { canceled, filePaths } = await (owner
      ? dialog.showOpenDialog(owner, options)
      : dialog.showOpenDialog(options))
    if (canceled || !filePaths.length) return []
    selectedFiles.clear()
    return filePaths.map((path) => {
      const id = randomUUID()
      selectedFiles.set(id, path)
      return { id, path }
    })
  })

  handle(backendChannels.enqueueIngestion, (name, selectionIds, start) => {
    if (typeof name !== 'string' || typeof start !== 'boolean') {
      throw new Error('Choose a knowledge and documents.')
    }
    knowledgeFilesPath(name)
    if (!Array.isArray(selectionIds) || !selectionIds.length) throw new Error('Choose documents.')
    const ids = [...new Set<unknown>(selectionIds)]
    const sources = ids.map((id) => {
      const path = typeof id === 'string' ? selectedFiles.get(id) : undefined
      if (!path) throw new Error('Browse for the documents again.')
      return path
    })
    ingestionQueue.add(name, sources, start)
    for (const id of ids) selectedFiles.delete(id as string)
  })
  handle(backendChannels.ingestionQueue, ingestionQueue.snapshot)
  handle(backendChannels.startIngestionQueue, ingestionQueue.start)
  handle(backendChannels.pauseIngestionQueue, ingestionQueue.pause)
  handle(backendChannels.cancelIngestionQueue, ingestionQueue.cancelAll)
  handle(backendChannels.clearIngestionHistory, (knowledge) => {
    if (knowledge !== undefined && typeof knowledge !== 'string')
      throw new Error('Choose a valid knowledge.')
    ingestionQueue.clearHistory(knowledge)
  })
  handle(backendChannels.removeKnowledgeFile, async (name, id) => {
    const path = knowledgeFilesPath(name)
    if (typeof id !== 'string' || !id.trim() || id === '.' || id === '..') {
      throw new Error('Choose a valid file.')
    }
    const { operation_id } = await request<{ operation_id: string }>(
      `${path}/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    )
    await waitForOperation(operation_id, 120_000, 'remove the document')
    scopeChanged()
  })
  handle(backendChannels.setConversationPinned, (id, pinned) => {
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || typeof pinned !== 'boolean') {
      throw new Error('Choose a valid conversation and pin state.')
    }
    return request<Conversation>(`/conversations/${id}/pinned`, {
      method: 'PATCH',
      body: { pinned }
    })
  })
  handle(backendChannels.renameConversation, (id, title) => {
    if (
      typeof id !== 'string' ||
      !/^[\w-]+$/.test(id) ||
      typeof title !== 'string' ||
      !title.trim()
    ) {
      throw new Error('Enter a valid conversation title.')
    }
    return request<Conversation>(`/conversations/${id}/title`, {
      method: 'PATCH',
      body: { title: title.trim() }
    })
  })
  handle(backendChannels.deleteConversation, async (id) => {
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) {
      throw new Error('Choose a valid conversation.')
    }
    const { operation_id } = await request<{ operation_id: string }>(`/conversations/${id}`, {
      method: 'DELETE'
    })
    await waitForOperation(operation_id, 30_000, 'delete the conversation')
  })

  async function waitForOperation(
    id: string,
    timeout: number,
    action: string,
    interval = 250
  ): Promise<void> {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const status = await request<{
        status: string
        is_finished: boolean
        error?: { message?: string }
      }>(`/operations/${encodeURIComponent(id)}`)
      if (status.status === 'completed') return
      if (status.is_finished) throw new Error(status.error?.message ?? `Could not ${action}.`)
      await delay(interval)
    }
    throw new Error('RAVEN has not confirmed the operation yet. Refresh to check its result.')
  }
  handle(backendChannels.createConversation, (selections) => {
    if (!Array.isArray(selections)) throw new Error('Choose a valid conversation scope.')
    const scope = selections.map((selection: unknown) => {
      if (!selection || typeof selection !== 'object') throw new Error('Choose a valid source.')
      const { knowledge_name, file_id, file_name } = selection as Record<string, unknown>
      if (
        typeof knowledge_name !== 'string' ||
        !knowledge_name.trim() ||
        (file_id != null && (typeof file_id !== 'string' || !file_id.trim())) ||
        (file_name != null && (typeof file_name !== 'string' || !file_name.trim()))
      )
        throw new Error('Choose a valid source.')
      return { knowledge_name, file_id, file_name }
    })
    return request<Conversation>('/conversations', {
      method: 'POST',
      body: { scope: { selections: scope } }
    })
  })
  handle(backendChannels.createKnowledge, async (name, summary) => {
    if (typeof name !== 'string' || !name.trim() || typeof summary !== 'string') {
      throw new Error('Enter a knowledge name.')
    }
    const knowledge = await request<Knowledge>('/knowledges', {
      method: 'POST',
      body: { name: name.trim(), user_summary: summary.trim() }
    })
    knowledgesChanged()
    return knowledge
  })
  handle(backendChannels.updateKnowledgeSummary, (name, summary) => {
    const path = knowledgeFilesPath(name).replace(/\/files$/, '')
    if (typeof summary !== 'string') throw new Error('Enter a valid summary.')
    return request<Knowledge>(path, { method: 'PATCH', body: { user_summary: summary } })
  })
  handle(backendChannels.deleteKnowledge, async (name) => {
    const path = knowledgeFilesPath(name).replace(/\/files$/, '')
    const { operation_id } = await request<{ operation_id: string }>(path, { method: 'DELETE' })
    await waitForOperation(operation_id, 120_000, 'delete the knowledge')
    knowledgesChanged()
    scopeChanged()
  })
}
