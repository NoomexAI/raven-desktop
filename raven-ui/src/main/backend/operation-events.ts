import type { OperationEvent } from '../../shared/backend'
import { desktopUserId } from '../../shared/configuration'
import { operationErrorMessage } from '../../shared/operation-error'

export async function readOperationEvents(
  connection: { baseUrl: string; token: string },
  operationId: string,
  cursor: string | undefined,
  signal: AbortSignal,
  onEvent: (event: OperationEvent) => void,
  onPayload?: (type: string, data: Record<string, unknown>, id: string) => void,
  userId = desktopUserId
): Promise<boolean> {
  const headers = new Headers({
    Authorization: `Bearer ${connection.token}`,
    'X-Raven-User-ID': userId,
    Accept: 'text/event-stream'
  })
  if (cursor) headers.set('Last-Event-ID', cursor)
  const response = await fetch(
    `${connection.baseUrl}/operations/${encodeURIComponent(operationId)}/events`,
    { headers, signal, redirect: 'error' }
  )
  if (!response.ok || !response.body) throw new Error('RAVEN event stream unavailable.')

  let pending = ''
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk
    let boundary: RegExpExecArray | null
    while ((boundary = /\r?\n\r?\n/.exec(pending))) {
      const lines = pending.slice(0, boundary.index).split(/\r?\n/)
      pending = pending.slice(boundary.index + boundary[0].length)
      const id = lines
        .find((line) => line.startsWith('id:'))
        ?.slice(3)
        .trim()
      const data = lines
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')
      if (!id || !data) continue

      const envelope = JSON.parse(data)
      if (envelope.operation_id !== operationId) continue
      const details = envelope.data ?? {}
      onPayload?.(envelope.type, details, id)
      onEvent({
        id,
        type: envelope.type,
        timestamp: envelope.timestamp,
        task: typeof envelope.task_name === 'string' ? envelope.task_name : undefined,
        model: typeof details.model === 'string' ? details.model : undefined,
        provider: typeof details.provider === 'string' ? details.provider : undefined,
        cached: typeof details.cached === 'boolean' ? details.cached : undefined,
        stage: typeof details.stage === 'string' ? details.stage : undefined,
        status: typeof details.status === 'string' ? details.status : undefined,
        completed: typeof details.completed === 'number' ? details.completed : undefined,
        total: typeof details.total === 'number' ? details.total : undefined,
        finalError:
          envelope.is_final && typeof details.error?.message === 'string'
            ? operationErrorMessage(details.error)
            : undefined
      })
      if (envelope.is_final) return true
    }
  }
  return false
}
