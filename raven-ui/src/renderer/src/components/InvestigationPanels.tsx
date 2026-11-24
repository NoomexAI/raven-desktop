import { useState } from 'react'
import type { Conversation, RetrievalSelection } from '../../../shared/backend'
import { useIngestionQueue } from '../backend/useIngestionQueue'
import { ResourcePanel } from './ResourcePanel'
import { ConversationScope } from './ConversationScope'
import { ConversationCard, KnowledgeCard } from './InvestigationCards'
import { formatResourceDate } from './resourceDate'
import { ConversationDetails } from './ConversationDetails'
import './resource-panel.css'

const recentPageSize = 20

export function ConversationsPanel({
  refreshKey,
  connected,
  activeConversationId,
  lastConversationId,
  onOpen,
  onUpdate,
  onDelete
}: {
  refreshKey?: string
  connected: boolean
  activeConversationId?: string
  lastConversationId?: string
  onOpen: (conversation: Conversation) => void
  onUpdate: (conversation: Conversation) => void
  onDelete: (id: string) => void
}): React.JSX.Element {
  const [recentLimit, setRecentLimit] = useState(recentPageSize)

  return (
    <ResourcePanel
      refreshKey={refreshKey}
      title="Conversations"
      resource="conversation"
      createInDialog
      connected={connected}
      scrollContent
      onScrollBackToTop={() => setRecentLimit(recentPageSize)}
      list={window.api.listConversations}
      create={async (form) => {
        const name = String(form.get('name') ?? '').trim()
        const selections = JSON.parse(
          String(form.get('scope-selections') ?? '[]')
        ) as RetrievalSelection[]
        if (form.get('scope-mode') === 'selected' && !selections.length) {
          throw new Error('Choose at least one knowledge or file.')
        }
        const item = await window.api.createConversation(selections)
        if (!name) return { item }
        try {
          return { item: await window.api.renameConversation(item.conversation_id, name) }
        } catch {
          return {
            item,
            notice:
              'Conversation created. Could not save the name. Use Rename on the card to try again.'
          }
        }
      }}
      identify={(item) => item.conversation_id}
      searchFields={(item) => ({
        title: item.title || 'Untitled conversation',
        createdAt: `${formatResourceDate(item.created_at)} ${item.created_at}`
      })}
      renderOverview={(items) => (
        <ConversationDetails
          refreshKey={refreshKey}
          conversation={items.find((item) => item.conversation_id === activeConversationId)}
          recent={items.find((item) => item.conversation_id === lastConversationId) ?? items[0]}
          connected={connected}
          onResume={onOpen}
        />
      )}
      renderList={({ items, searchTerms, replaceItem, removeItem }) => (
        <>
          {[true, false].map((pinned) => {
            const group = items.filter((item) => item.pinned === pinned)
            if (group.length === 0) return null
            const visible = pinned ? group : group.slice(0, recentLimit)
            return (
              <section
                key={String(pinned)}
                className="conversation-section"
                aria-label={pinned ? 'Pinned conversations' : 'Recent conversations'}
              >
                <h3 className="resource-panel__group-title">{pinned ? 'Pinned' : 'Recent'}</h3>
                <ul className="resource-panel__list">
                  {visible.map((item) => (
                    <ConversationCard
                      key={item.conversation_id}
                      conversation={item}
                      searchTerms={searchTerms}
                      selected={activeConversationId === item.conversation_id}
                      connected={connected}
                      onSelect={() => onOpen(item)}
                      onUpdate={(item) => {
                        replaceItem(item)
                        onUpdate(item)
                      }}
                      onDelete={() => {
                        removeItem(item.conversation_id)
                        onDelete(item.conversation_id)
                      }}
                    />
                  ))}
                </ul>
                {!pinned && group.length > recentLimit && (
                  <button
                    className="resource-panel__see-more"
                    type="button"
                    onClick={() => setRecentLimit((limit) => limit + recentPageSize)}
                  >
                    See more
                  </button>
                )}
              </section>
            )
          })}
        </>
      )}
      fields={
        <>
          <label>
            Name (optional)
            <input name="name" maxLength={500} />
          </label>
          <ConversationScope connected={connected} />
        </>
      }
    />
  )
}

export function LibraryPanel({ connected }: { connected: boolean }): React.JSX.Element {
  const { completedByKnowledge } = useIngestionQueue()
  return (
    <ResourcePanel
      title="Library"
      resource="knowledge"
      connected={connected}
      scrollContent
      list={window.api.listKnowledges}
      create={async (form) => ({
        item: await window.api.createKnowledge(
          String(form.get('name')),
          String(form.get('summary'))
        )
      })}
      identify={(item) => item.name}
      searchFields={(item) => ({
        title: item.name,
        summary: item.user_summary,
        createdAt: `${formatResourceDate(item.created_at)} ${item.created_at}`
      })}
      renderList={({
        items,
        searchTerms,
        selection,
        select,
        revision,
        replaceItem,
        removeItem
      }) => (
        <ul className="resource-panel__list resource-panel__list--library">
          {items.map((item) => (
            <KnowledgeCard
              key={item.name}
              knowledge={item}
              searchTerms={searchTerms}
              expanded={selection === item.name}
              connected={connected}
              revision={revision}
              ingestionRevision={
                Object.hasOwn(completedByKnowledge, item.name) ? completedByKnowledge[item.name] : 0
              }
              onToggle={() => select(selection === item.name ? undefined : item.name)}
              onUpdate={replaceItem}
              onDelete={() => removeItem(item.name)}
            />
          ))}
        </ul>
      )}
      fields={
        <>
          <label>
            Name
            <input name="name" required maxLength={255} />
          </label>
          <label>
            Description
            <textarea name="summary" rows={3} maxLength={32768} />
          </label>
        </>
      }
    />
  )
}
