import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import {
  backendChannels,
  type Conversation,
  type Knowledge,
  type KnowledgeFile,
  type ModelSpecInput,
  type ModelStatus
} from '../../shared/backend'
import type { RavenProcess } from './process'
import { toLiteLLMOptions } from '../../shared/modelOptions'

export function registerBackendIpc(server: RavenProcess, rendererUrl: string): void {
  function handle(channel: string, handler: (...args: unknown[]) => unknown): void {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const window = BrowserWindow.fromWebContents(event.sender)
      if (
        !window ||
        event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url !== rendererUrl
      ) {
        throw new Error('This page cannot access the RAVEN backend.')
      }
      return handler(...args)
    })
  }

  async function request<T>(
    path: string,
    mutation?: { method: 'POST' | 'PATCH' | 'DELETE'; body?: object }
  ): Promise<T> {
    const connection = server.connection
    if (!connection) throw new Error('The RAVEN backend is unavailable.')
    const response = await fetch(`${connection.baseUrl}${path}`, {
      method: mutation?.method ?? 'GET',
      headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' },
      body: mutation?.body ? JSON.stringify(mutation.body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000)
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
  handle(backendChannels.ollamaModels, async () => {
    const { items } = await request<{ items: { model: string | null }[] }>(
      '/providers/ollama/models'
    )
    return [...new Set(items.flatMap(({ model }) => (model ? [model] : [])))].sort()
  })
  handle(backendChannels.configureModels, async (pair) => {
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
      if (provider === 'ollama') return { provider, model }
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
    const llmOptions = toLiteLLMOptions('llm', llm.options, llm.apiBase)
    const embeddingOptions = toLiteLLMOptions('embedding', embedding.options, embedding.apiBase)
    const [llmRef, embeddingRef] = await Promise.all(
      [llm, embedding].map((spec) =>
        spec.apiKey ? server.addSessionCredential(spec.apiKey) : spec.apiKeyRef
      )
    )
    const { operation_id } = await request<{ operation_id: string }>('/provider/models/configure', {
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
    await waitForOperation(operation_id, 120_000, 'configure the model pair')
    return request<ModelStatus>('/runtime')
  })
  handle(backendChannels.conversations, () =>
    list<Conversation>('/conversations', 'after_conversation_id')
  )
  handle(backendChannels.knowledges, () => list<Knowledge>('/knowledges', 'after_name'))
  handle(backendChannels.knowledgeFiles, (name) => {
    if (typeof name !== 'string' || !name.trim() || name === '.' || name === '..') {
      throw new Error('Choose a valid knowledge.')
    }
    return list<KnowledgeFile>(`/knowledges/${encodeURIComponent(name)}/files`, 'after_file_id')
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

  async function waitForOperation(id: string, timeout: number, action: string): Promise<void> {
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const status = await request<{
        status: string
        is_finished: boolean
        error?: { message?: string }
      }>(`/operations/${encodeURIComponent(id)}`)
      if (status.status === 'completed') return
      if (status.is_finished) throw new Error(status.error?.message ?? `Could not ${action}.`)
      await delay(250)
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
