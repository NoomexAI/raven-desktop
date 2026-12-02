import type { AgentHistoryPage, AgentTurn } from '../../shared/agent'
import { historyPageSize, type PageOrder } from '../../shared/pagination'

type Message = { message_id: number; turn_id: string }
type MessagePage = { items: Message[]; next_cursor: number | null }

export function createAgentHistory(request: <T>(path: string) => Promise<T>): {
  page: (conversationId: string, after: number) => Promise<AgentHistoryPage>
  count: (conversationId: string) => Promise<number>
} {
  async function messages(
    conversationId: string,
    after: number,
    order: PageOrder
  ): Promise<MessagePage> {
    const path = `/conversations/${encodeURIComponent(conversationId)}/messages`
    const query = new URLSearchParams({ after_message_id: String(after), order })
    const page = await request<MessagePage>(`${path}?${query}`)
    let cursor = after
    for (const message of page.items) {
      const id = message.message_id
      if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        (cursor && (order === 'desc' ? id >= cursor : id <= cursor))
      )
        throw new Error('Invalid conversation history cursor.')
      cursor = id
    }
    if (page.next_cursor !== null && (!page.items.length || page.next_cursor !== cursor))
      throw new Error('Invalid conversation history cursor.')
    return page
  }
  async function page(conversationId: string, after: number): Promise<AgentHistoryPage> {
    const ids = new Set<string>()
    let cursor = after
    let next: number | null = null
    scan: for (;;) {
      const chunk = await messages(conversationId, cursor, 'desc')
      for (const message of chunk.items) {
        if (ids.size === historyPageSize && !ids.has(message.turn_id)) {
          // Keep the first message of the next turn available to the next page.
          next = cursor
          break scan
        }
        ids.add(message.turn_id)
        cursor = message.message_id
      }
      if (chunk.next_cursor === null) break
    }

    const items: AgentTurn[] = []
    const turnIds = [...ids]
    const base = `/conversations/${encodeURIComponent(conversationId)}/turns`
    for (let index = 0; index < turnIds.length; index += 4) {
      items.push(
        ...(await Promise.all(
          turnIds
            .slice(index, index + 4)
            .map((id) => request<AgentTurn>(`${base}/${encodeURIComponent(id)}`))
        ))
      )
    }
    return { items, next_cursor: next }
  }
  async function count(conversationId: string): Promise<number> {
    let cursor = 0
    let lastTurn: string | undefined
    let count = 0
    for (;;) {
      const chunk = await messages(conversationId, cursor, 'asc')
      for (const message of chunk.items) {
        if (message.turn_id !== lastTurn) count++
        lastTurn = message.turn_id
      }
      if (chunk.next_cursor === null) return count
      cursor = chunk.next_cursor
    }
  }
  return { page, count }
}
