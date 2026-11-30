import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { taskIsActive, type Conversation, type OperationEvent } from '../../shared/backend'
import type { AgentRun, AgentTurn } from '../../shared/agent'

type Dependencies = {
  request: <T>(path: string, mutation?: { method: 'POST'; body?: object }) => Promise<T>
  events: (
    id: string,
    cursor: string | undefined,
    signal: AbortSignal,
    event: (event: OperationEvent) => void,
    payload: (type: string, data: Record<string, unknown>, id: string) => void
  ) => Promise<boolean>
  lifetime: () => AbortSignal
  publish: (run: AgentRun) => void
  activityBusy: (conversationId: string) => boolean
}
export function createAgentTasks(deps: Dependencies): {
  send: (conversationId: string, query: string) => Promise<void>
  cancel: (id: string) => Promise<void>
  busy: (conversationId: string) => boolean
  history: (conversationId: string) => Promise<AgentTurn[]>
  snapshot: () => AgentRun[]
} {
  const runs = new Map<string, AgentRun>()
  const path = (id: string): string => `/conversations/${encodeURIComponent(id)}`
  const update = (id: string, patch: Partial<AgentRun>): void => {
    const next = { ...runs.get(id)!, ...patch }
    runs.set(id, next)
    deps.publish(next)
  }
  const busy = (cid: string): boolean =>
    [...runs.values()].some((run) => run.conversationId === cid && taskIsActive(run))
  async function cancel(id: string): Promise<void> {
    const run = runs.get(id)
    if (!run || !taskIsActive(run) || run.cancelling) return
    update(id, { cancelling: true })
    if (run.operationId) {
      try {
        await deps.request(`/operations/${run.operationId}/cancel`, { method: 'POST' })
      } catch (error) {
        update(id, { cancelling: false, error: String(error) })
      }
    }
  }
  async function track(id: string): Promise<void> {
    const seen = new Set<string>()
    let cursor: string | undefined
    let finishedRetries = 0
    while (!deps.lifetime().aborted && taskIsActive(runs.get(id))) {
      const run = runs.get(id)!
      try {
        await deps.events(
          run.operationId!,
          cursor,
          AbortSignal.any([deps.lifetime(), AbortSignal.timeout(60000)]),
          (event) => {
            cursor = event.id
            const current = runs.get(id)!
            if (!current.events?.some((item) => item.id === event.id))
              update(id, { events: [...(current.events ?? []), event] })
          },
          (type, data, eventId) => {
            if (seen.has(eventId)) return
            seen.add(eventId)
            const current = runs.get(id)!
            if (type === 'chat.response_delta' && typeof data.delta === 'string')
              update(id, { response: current.response + data.delta })
            if (type === 'chat.thinking_delta' && typeof data.delta === 'string')
              update(id, { thinking: current.thinking + data.delta })
            if (type === 'chat.completed' && typeof data.response === 'string')
              update(id, { response: data.response })
            if (
              type === 'chat.tool_call' &&
              typeof data.call_id === 'string' &&
              typeof data.name === 'string'
            )
              update(id, { tools: [...current.tools, { call_id: data.call_id, name: data.name }] })
            if (type === 'chat.tool_result')
              update(id, {
                tools: current.tools.map((tool) =>
                  tool.call_id === data.call_id ? { ...tool, ok: data.ok === true } : tool
                )
              })
          }
        )
      } catch (error) {
        update(id, { statusError: `Reconnecting… ${String(error)}` })
      }
      if (deps.lifetime().aborted) break
      let checkingSavedTurn = false
      try {
        const status = await deps.request<{
          status: string
          is_finished: boolean
          error?: { message?: string }
        }>(`/operations/${run.operationId}`)
        if (status.is_finished) {
          const cancelled = status.status === 'cancelled'
          if (status.status === 'completed' || cancelled) {
            checkingSavedTurn = true
            const turn = await deps
              .request<AgentTurn>(`${path(run.conversationId)}/turns/${run.turnId}`)
              .catch((error: unknown) => {
                // Cancellation can arrive after Raven has committed the turn.
                if (
                  cancelled &&
                  error instanceof Error &&
                  'status' in error &&
                  error.status === 404
                )
                  return undefined
                throw error
              })
            if (turn) {
              if (!turn.result) throw new Error('The saved turn has no response.')
              const conversation = await deps
                .request<Conversation>(path(run.conversationId))
                .catch(() => undefined)
              update(id, {
                status: 'completed',
                response: turn.result.response,
                thinking: turn.result.thinking,
                tools: turn.result.tool_calls,
                conversation,
                cancelling: false,
                error: undefined,
                statusError: undefined
              })
              return
            }
          }
          update(id, {
            status: cancelled ? 'cancelled' : 'failed',
            cancelling: false,
            error: status.error?.message,
            statusError: undefined
          })
          return
        }
        update(id, { statusError: undefined })
      } catch (error) {
        update(id, { statusError: `Status check failed. Retrying… ${String(error)}` })
        if (checkingSavedTurn && ++finishedRetries >= 8) {
          update(id, {
            status: 'failed',
            cancelling: false,
            error: 'Could not confirm the saved turn. Refresh the conversation before retrying.'
          })
          return
        }
      }
      await delay(1000, undefined, { signal: deps.lifetime() }).catch(() => undefined)
    }
    update(id, {
      status: 'failed',
      cancelling: false,
      error: 'The backend stopped before the turn could be confirmed.'
    })
  }
  async function send(conversationId: string, query: string): Promise<void> {
    if (busy(conversationId) || deps.activityBusy(conversationId))
      throw new Error('Wait for this conversation’s current operation to finish.')
    if (!query.trim() || query.length > 32768)
      throw new Error('Enter a message of at most 32,768 characters.')
    const id = randomUUID()
    runs.set(id, {
      id,
      conversationId,
      query: query.trim(),
      response: '',
      thinking: '',
      tools: [],
      status: 'starting',
      cancelling: false,
      startedAt: new Date().toISOString()
    })
    update(id, {})
    try {
      const accepted = await deps.request<{ operation_id: string; turn_id: string }>(
        `${path(conversationId)}/turns`,
        { method: 'POST', body: { user_query: query.trim(), retrieval_mode: 'auto' } }
      )
      update(id, {
        operationId: accepted.operation_id,
        turnId: accepted.turn_id,
        status: 'running'
      })
      if (runs.get(id)!.cancelling) {
        try {
          await deps.request(`/operations/${accepted.operation_id}/cancel`, { method: 'POST' })
        } catch (error) {
          update(id, { cancelling: false, error: String(error) })
        }
      }
      void track(id)
    } catch (error) {
      update(id, { status: 'failed', cancelling: false, error: String(error) })
      throw error
    }
  }
  async function history(conversationId: string): Promise<AgentTurn[]> {
    const ids = new Set<string>()
    let cursor = 0
    for (;;) {
      const page = await deps.request<{ items: { turn_id: string }[]; next_cursor: number | null }>(
        `${path(conversationId)}/messages?after_message_id=${cursor}`
      )
      page.items.forEach((message) => ids.add(message.turn_id))
      if (page.next_cursor === null) break
      if (page.next_cursor <= cursor) throw new Error('Invalid conversation history cursor.')
      cursor = page.next_cursor
    }
    const turns: AgentTurn[] = []
    for (const turnId of ids)
      turns.push(
        await deps.request<AgentTurn>(`${path(conversationId)}/turns/${encodeURIComponent(turnId)}`)
      )
    return turns
  }
  return { send, cancel, busy, history, snapshot: () => [...runs.values()] }
}
