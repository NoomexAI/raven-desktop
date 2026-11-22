import type { ConversationAccessState } from '../../../shared/conversation-access'
import './conversation-access.css'

export function ConversationAccessNotice({
  state,
  connected
}: {
  state?: ConversationAccessState
  connected: boolean
}): React.JSX.Element | null {
  if (state?.access?.readOnly)
    return (
      <div className="conversation-access-notice" role="status">
        <strong>Read-only conversation</strong>
        <p>
          Scoped resources are missing. History remains available; manual activities and agent turns
          are disabled.
        </p>
        <ul>
          {state.access.missing.map((resource) => (
            <li key={resource}>{resource}</li>
          ))}
        </ul>
      </div>
    )
  if (!connected) return null
  if (state?.error)
    return (
      <p className="conversation-access-notice" role="status">
        Cannot verify the conversation’s scope. New activities and agent turns are disabled until
        the scope can be checked. {state.error}
      </p>
    )
  if (!state?.access)
    return (
      <p className="conversation-access-notice" role="status">
        Checking conversation scope…
      </p>
    )
  return null
}
