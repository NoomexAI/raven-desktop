import { useEffect, useState } from 'react'
import type { Conversation } from '../../../shared/backend'
import { useIngestionQueue } from '../backend/useIngestionQueue'
import { ResourcePanel, type ResourcePage } from './ResourcePanel'
import type { InvestigationCreation } from './InvestigationCreationDialog'
import { ConversationCard, KnowledgeCard } from './InvestigationCards'
import { formatResourceDate } from './resourceDate'
import { ConversationDetails } from './ConversationDetails'
import './resource-panel.css'

const recentPageSize = 20

async function recentConversations(after?: string): Promise<ResourcePage<Conversation>> {
  const page = await window.api.listSidebarConversations(after)
  const cursor = page.next_cursor
  if (cursor !== null && (!cursor || cursor === after))
    throw new Error('RAVEN returned an invalid conversation cursor.')
  return {
    items: [...page.pinned, ...page.items],
    more: cursor === null ? undefined : () => recentConversations(cursor)
  }
}

function listConversationResources(
  searching: boolean
): Promise<ResourcePage<Conversation> | Conversation[]> {
  return searching ? window.api.listConversations() : recentConversations()
}

export function ConversationsPanel({
  refreshKey,
  connected,
  creation,
  onCreate,
  activeConversation,
  lastConversationId,
  onOpen,
  onUpdate,
  onDelete
}: {
  refreshKey?: string
  connected: boolean
  creation?: InvestigationCreation
  onCreate: () => void
  activeConversation?: Conversation
  lastConversationId?: string
  onOpen: (conversation: Conversation) => void
  onUpdate: (conversation: Conversation) => void
  onDelete: (id: string) => void
}): React.JSX.Element {
  const [recentLimit, setRecentLimit] = useState(recentPageSize)
  const [editRevision, setEditRevision] = useState(0)
  const [last, setLast] = useState<Conversation | null>(null)
  useEffect(() => window.api.onConversationEdited(() => setEditRevision((value) => value + 1)), [])
  useEffect(() => {
    if (!connected || activeConversation || !lastConversationId) return
    let current = true
    void window.api.getConversation(lastConversationId).then(
      (item) => {
        if (current) setLast(item)
      },
      () => {
        if (current) setLast(null)
      }
    )
    return () => {
      current = false
    }
  }, [activeConversation, connected, lastConversationId])

  return (
    <ResourcePanel
      refreshKey={`${refreshKey ?? ''}:${editRevision}`}
      title="Conversations"
      resource="conversation"
      connected={connected}
      scrollContent
      searchAll
      onScrollBackToTop={() => setRecentLimit(recentPageSize)}
      list={listConversationResources}
      creation={creation}
      onCreate={onCreate}
      identify={(item) => item.conversation_id}
      searchFields={(item) => ({
        title: item.title || 'Untitled conversation',
        createdAt: `${formatResourceDate(item.created_at)} ${item.created_at}`
      })}
      renderOverview={(items) => (
        <ConversationDetails
          refreshKey={refreshKey}
          conversation={
            items.find((item) => item.conversation_id === activeConversation?.conversation_id) ??
            activeConversation
          }
          recent={
            items.find((item) => item.conversation_id === lastConversationId) ??
            (last?.conversation_id === lastConversationId ? (last ?? undefined) : undefined) ??
            items.reduce<Conversation | undefined>(
              (newest, item) => (!newest || item.last_edited > newest.last_edited ? item : newest),
              undefined
            )
          }
          connected={connected}
          onResume={onOpen}
        />
      )}
      renderList={({ items, searchTerms, replaceItem, removeItem, loadMore, loadingMore }) => (
        <>
          {[true, false].map((pinned) => {
            const group = items.filter((item) => item.pinned === pinned)
            if (group.length === 0) return null
            if (pinned)
              group.sort(
                (left, right) =>
                  right.created_at.localeCompare(left.created_at) ||
                  right.conversation_id.localeCompare(left.conversation_id)
              )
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
                      selected={activeConversation?.conversation_id === item.conversation_id}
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
                {!pinned && (group.length > recentLimit || loadMore) && (
                  <button
                    className="resource-panel__see-more"
                    type="button"
                    disabled={loadingMore}
                    onClick={() => {
                      const next = recentLimit + recentPageSize
                      if (group.length >= next || !loadMore) setRecentLimit(next)
                      else loadMore(() => setRecentLimit(next))
                    }}
                  >
                    {loadingMore ? 'Loading…' : 'See more'}
                  </button>
                )}
              </section>
            )
          })}
        </>
      )}
    />
  )
}

export function LibraryPanel({
  connected,
  creation,
  onCreate
}: {
  connected: boolean
  creation?: InvestigationCreation
  onCreate: () => void
}): React.JSX.Element {
  const { completedByKnowledge } = useIngestionQueue()
  return (
    <ResourcePanel
      title="Library"
      resource="knowledge"
      connected={connected}
      scrollContent
      list={window.api.listKnowledges}
      creation={creation}
      onCreate={onCreate}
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
    />
  )
}
