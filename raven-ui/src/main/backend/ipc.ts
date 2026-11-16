import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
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

const operationStatusTimeout = 60_000

export function registerBackendIpc(
  server: RavenProcess,
  rendererUrl: string,
  quickAccess: {
    open: (section?: QuickAccessSection, knowledge?: string) => void
    close: () => void
    route: () => QuickAccessRoute
  }
): void {
  const quickAccessUrl = new URL(rendererUrl)
  quickAccessUrl.hash = 'quick-access'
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

  const tasks = createQuickAccessTasks(
    (id) => request(`/operations/${encodeURIComponent(id)}`, undefined, operationStatusTimeout),
    (id) => request(`/operations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    (snapshot) => {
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
  handle(backendChannels.openQuickAccess, (section, knowledge) => {
    if (section !== undefined && section !== 'models' && section !== 'ingestion') {
      throw new Error('Unknown Quick Access section.')
    }
    if (knowledge !== undefined) knowledgeFilesPath(knowledge)
    quickAccess.open(section, typeof knowledge === 'string' ? knowledge : undefined)
  })
  handle(backendChannels.quickAccessRoute, quickAccess.route)
  handle(backendChannels.closeQuickAccess, quickAccess.close)
  handle(backendChannels.quickAccessTasks, tasks.snapshot)
  handle(backendChannels.cancelQuickAccessTask, (section) => {
    if (section !== 'models' && section !== 'ingestion') throw new Error('Unknown task.')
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
    const headers = new Headers({ Authorization: `Bearer ${connection.token}` })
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
      throw new Error(payload?.error?.message ?? `RAVEN returned HTTP ${response.status}.`)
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

  handle(backendChannels.status, () => server.status)
  handle(backendChannels.modelStatus, () => request<ModelStatus>('/runtime'))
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
  let selectedFile: { id: string; source: string } | undefined
  handle(backendChannels.pickKnowledgeFile, async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Choose a document to ingest',
      properties: ['openFile'],
      filters: [{ name: 'Documents', extensions: ['txt', 'md', 'docx', 'pdf'] }]
    }
    const owner = BrowserWindow.getFocusedWindow()
    const {
      canceled,
      filePaths: [source]
    } = await (owner ? dialog.showOpenDialog(owner, options) : dialog.showOpenDialog(options))
    if (canceled || !source) return null
    selectedFile = { id: randomUUID(), source }
    return { id: selectedFile.id, name: basename(source) }
  })

  handle(backendChannels.ingestKnowledgeFile, async (name, selectionId) => {
    const path = knowledgeFilesPath(name)
    const selection = selectedFile
    if (!selection || selection.id !== selectionId || typeof name !== 'string') {
      throw new Error('Browse for the document again.')
    }
    const filename = basename(selection.source)
    await tasks.run(
      'ingestion',
      async () => {
        const body = new FormData()
        body.set('file', await openAsBlob(selection.source), filename)
        return request<{ operation_id: string }>(path, { method: 'POST', body })
      },
      {
        knowledge: name,
        filename
      }
    )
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
  handle(backendChannels.createConversation, (knowledge) => {
    if (knowledge !== undefined && (typeof knowledge !== 'string' || !knowledge.trim())) {
      throw new Error('Choose a valid knowledge.')
    }
    return request<Conversation>('/conversations', {
      method: 'POST',
      body: { scope: { selections: knowledge ? [{ knowledge_name: knowledge }] : [] } }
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
}
