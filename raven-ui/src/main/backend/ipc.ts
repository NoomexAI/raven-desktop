import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import { openAsBlob } from 'node:fs'
import { basename } from 'node:path'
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
import { desktopUserId } from '../../shared/configuration'
import { registerNavigationIpc } from './navigation'
import { createRetrievalTasks } from './retrieval-tasks'
import { retrievalChannels } from '../../shared/retrieval'
import { validateEvidence, validateRetrievalInput } from '../../shared/retrieval-input'
import { registerEvidenceFiles } from './evidence-files'
import { createActivityTasks } from './activity-tasks'
import { createAgentTasks } from './agent-tasks'
import { agentChannels } from '../../shared/agent'
import { taskIsActive } from '../../shared/backend'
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
    close: () => void
    route: () => QuickAccessRoute
  },
  history: ReturnType<typeof createStatusHistory>,
  appearance: ReturnType<typeof createAppearancePreferences>
): void {
  const quickAccessUrl = new URL(rendererUrl)
  quickAccessUrl.hash = 'quick-access'
  let submittedModels: ModelStatus['models'] | undefined
  let confirmedModels: ModelStatus['models'] | undefined
  function handle(channel: string, handler: (...args: unknown[]) => unknown): void {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (
        !window ||
        event.senderFrame !== event.sender.mainFrame ||
        (event.senderFrame.url !== rendererUrl && event.senderFrame.url !== quickAccessUrl.href)
      ) {
        throw new Error('This page cannot access the RAVEN backend.')
      }
      return handler(...args)
    })
  }

  registerEvidenceFiles(handle)
  const tasks = createQuickAccessTasks(
    (id) => request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    (snapshot) => {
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
        onEvent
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
      section !== 'configuration'
    ) {
      throw new Error('Unknown Quick Access section.')
    }
    if (knowledge !== undefined) knowledgeFilesPath(knowledge)
    quickAccess.open(section, typeof knowledge === 'string' ? knowledge : undefined)
  })
  handle(backendChannels.quickAccessRoute, quickAccess.route)
  handle(backendChannels.closeQuickAccess, quickAccess.close)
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
    const connection = server.connection
    if (!connection) throw new Error('The RAVEN backend is unavailable.')
    const multipart = mutation?.body instanceof FormData ? mutation.body : undefined
    const headers = new Headers({
      Authorization: `Bearer ${connection.token}`,
      'X-Raven-User-ID': desktopUserId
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
      throw new Error(
        payload?.error?.message ??
          (typeof payload?.detail === 'string' ? payload.detail : undefined) ??
          `RAVEN returned HTTP ${response.status}.`
      )
    }
    return response.json() as Promise<T>
  }

  async function list<T>(path: string, cursorParam: string): Promise<T[]> {
    const items: T[] = []
    let cursor: string | null = null
    do {
      const query = cursor ? `?${new URLSearchParams({ [cursorParam]: cursor })}` : ''
      const page: { items: T[]; next_cursor: string | null } = await request(`${path}${query}`)
      items.push(...page.items)
      cursor = page.next_cursor
    } while (cursor)
    return items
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
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload)
    },
    publish: (run) => {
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
  handle(activityChannels.list, (id, after) =>
    request(
      `/conversations/${activityIdentifier(id)}/activities?after_sequence=${activityCursor(after)}&limit=50`
    )
  )
  handle(activityChannels.snapshot, activityTasks.snapshot)
  const agentTasks = createAgentTasks({
    request: (path, mutation) => request(path, mutation, operationStatusTimeout),
    lifetime: () => server.requestSignal,
    activityBusy: (id) =>
      activityTasks.snapshot().some((run) => run.conversationId === id && taskIsActive(run)),
    events: (id, cursor, signal, onEvent, onPayload) => {
      if (!server.connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload)
    },
    publish: (run) => {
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
  handle(agentChannels.send, (id, query) => {
    if (typeof query !== 'string') throw new Error('Enter a message.')
    return agentTasks.send(activityIdentifier(id), query)
  })
  handle(agentChannels.cancel, (id) => agentTasks.cancel(activityIdentifier(id)))
  handle(agentChannels.history, (id) => agentTasks.history(activityIdentifier(id)))
  handle(agentChannels.snapshot, agentTasks.snapshot)
  handle(activityChannels.run, (id, card, input) => {
    if (agentTasks.busy(activityIdentifier(id)))
      throw new Error('Wait for the agent turn to finish.')
    return activityTasks.run(
      activityIdentifier(id),
      activityIdentifier(card),
      validateActivityInput(input)
    )
  })
  handle(activityChannels.cancel, (id) => activityTasks.cancel(activityIdentifier(id)))
  handle(activityChannels.remove, (conversationId, activityId, runId) =>
    activityTasks.remove(
      activityIdentifier(conversationId),
      activityId === undefined ? undefined : activityIdentifier(activityId),
      runId === undefined ? undefined : activityIdentifier(runId)
    )
  )
  const retrievalTasks = createRetrievalTasks({
    submit: (path, body) => request(path, { method: 'POST', body }),
    status: (id) =>
      request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    cancel: (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    events: (id, cursor, signal, onEvent, onPayload) => {
      if (!server.connection) throw new Error('The RAVEN backend is unavailable.')
      return readOperationEvents(server.connection, id, cursor, signal, onEvent, onPayload)
    },
    lifetime: server.requestSignal,
    publish: (workspace) => {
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
  handle(retrievalChannels.cancel, (tabId) => retrievalTasks.cancel(workspaceId(tabId)))
  registerNavigationIpc(handle, request)
  handle(backendChannels.appearance, appearance.get)
  handle(backendChannels.setAppearance, appearance.set)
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
    list<Conversation>('/conversations', 'after_conversation_id')
  )
  handle(backendChannels.knowledges, () => list<Knowledge>('/knowledges', 'after_name'))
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
  handle(backendChannels.createKnowledge, (name, summary) => {
    if (typeof name !== 'string' || !name.trim() || typeof summary !== 'string') {
      throw new Error('Enter a knowledge name.')
    }
    return request<Knowledge>('/knowledges', {
      method: 'POST',
      body: { name: name.trim(), user_summary: summary.trim() }
    })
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
  })
}
