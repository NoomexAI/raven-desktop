import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import {
  backendChannels,
  type Conversation,
  type Knowledge,
  type KnowledgeFile
} from '../../shared/backend'
import type { RavenProcess } from './process'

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
    const operation = await request<{ operation_id: string }>(`/conversations/${id}`, {
      method: 'DELETE'
    })
    const deadline = Date.now() + 30_000
    while (Date.now() < deadline) {
      const status = await request<{
        status: string
        is_finished: boolean
        error?: { message?: string }
      }>(`/operations/${encodeURIComponent(operation.operation_id)}`)
      if (status.status === 'completed') return
      if (status.is_finished)
        throw new Error(status.error?.message ?? 'Could not delete the conversation.')
      await delay(250)
    }
    throw new Error('RAVEN has not confirmed deletion yet. Refresh the list to check.')
  })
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
