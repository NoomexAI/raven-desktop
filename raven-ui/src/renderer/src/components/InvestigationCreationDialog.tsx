import { useState, type FormEvent } from 'react'
import type { RetrievalSelection } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { ConversationScope } from './ConversationScope'
import { ResourceCreationDialog } from './ResourceCreationDialog'

export type InvestigationResource = 'conversation' | 'knowledge'

export type InvestigationCreation = {
  resource: InvestigationResource
  id: string
  notice?: string
}

export function InvestigationCreationDialog({
  resource,
  connected,
  onClose,
  onCreated
}: {
  resource: InvestigationResource
  connected: boolean
  onClose: () => void
  onCreated: (creation: InvestigationCreation) => void
}): React.JSX.Element {
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const isConversation = resource === 'conversation'

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!connected || creating) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '')
    setCreating(true)
    setError('')
    try {
      if (!isConversation) {
        const item = await window.api.createKnowledge(name, String(form.get('summary') ?? ''))
        onCreated({ resource, id: item.name })
        return
      }
      const selections = JSON.parse(
        String(form.get('scope-selections') ?? '[]')
      ) as RetrievalSelection[]
      if (form.get('scope-mode') === 'selected' && !selections.length) {
        throw new Error('Choose at least one knowledge or file.')
      }
      const item = await window.api.createConversation(selections)
      let notice: string | undefined
      if (name.trim()) {
        try {
          await window.api.renameConversation(item.conversation_id, name.trim())
        } catch {
          notice =
            'Conversation created. Could not save the name. Use Rename on the card to try again.'
        }
      }
      onCreated({ resource, id: item.conversation_id, notice })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setCreating(false)
    }
  }

  return (
    <ResourceCreationDialog title={`Create ${resource}`} creating={creating} onClose={onClose}>
      <form className="resource-panel__form" onSubmit={(event) => void submit(event)}>
        <fieldset disabled={creating || !connected}>
          <label>
            {isConversation ? 'Name (optional)' : 'Name'}
            <input name="name" maxLength={isConversation ? 500 : 255} required={!isConversation} />
          </label>
          {isConversation ? (
            <ConversationScope connected={connected} />
          ) : (
            <label>
              Description
              <textarea name="summary" rows={3} maxLength={32768} />
            </label>
          )}
          <div className="resource-panel__form-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit">{creating ? 'Creating…' : `Create ${resource}`}</button>
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </form>
    </ResourceCreationDialog>
  )
}
