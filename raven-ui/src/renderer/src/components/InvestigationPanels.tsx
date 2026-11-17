import { useEffect, useState } from 'react'
import type { Knowledge } from '../../../shared/backend'
import { useIngestionQueue } from '../backend/useIngestionQueue'
import { ResourcePanel } from './ResourcePanel'
import { ConversationCard, KnowledgeCard } from './InvestigationCards'
import { formatResourceDate } from './resourceDate'
import './resource-panel.css'

const recentPageSize = 20

function ConversationScope(): React.JSX.Element {
  const [options, setOptions] = useState<Knowledge[]>([])
  const [loading, setLoading] = useState(true)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let cancelled = false
    void window.api.listKnowledges().then(
      (items) => {
        if (cancelled) return
        setOptions(items)
        setLoading(false)
      },
      () => {
        if (cancelled) return
        setUnavailable(true)
        setLoading(false)
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <label>
      Search scope
      <select name="knowledge">
        <option value="">All knowledges</option>
        {options.map(({ name }) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      {loading && <small role="status">Loading knowledges…</small>}
      {unavailable && <small role="alert">Could not load knowledge scopes.</small>}
    </label>
  )
}

export function ConversationsPanel({ connected }: { connected: boolean }): React.JSX.Element {
  const [recentLimit, setRecentLimit] = useState(recentPageSize)

  return (
    <ResourcePanel
      title="Conversations"
      resource="conversation"
      connected={connected}
      scrollContent
      onScrollBackToTop={() => setRecentLimit(recentPageSize)}
      list={window.api.listConversations}
      create={async (form) => {
        const name = String(form.get('name') ?? '').trim()
        const item = await window.api.createConversation(
          String(form.get('knowledge') ?? '') || undefined
        )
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
      renderList={({ items, searchTerms, selection, select, replaceItem, removeItem }) => (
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
                      selected={selection === item.conversation_id}
                      connected={connected}
                      onSelect={() => select(item.conversation_id)}
                      onUpdate={replaceItem}
                      onDelete={() => removeItem(item.conversation_id)}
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
          <ConversationScope />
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
      renderList={({ items, searchTerms, selection, select, revision }) => (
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
