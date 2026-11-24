import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import type { Conversation, Knowledge, KnowledgeFile } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { ResourceCreationDialog } from './ResourceCreationDialog'

import { formatResourceDate } from './resourceDate'
import { SearchHighlight } from './SearchHighlight'
import type { ResourceSearchTerms } from './ResourcePanel'
import { useGeneralPreferences } from '../preferences/general-context'

function matchesDate(text: string, terms: readonly string[]): boolean {
  return terms.some((term) => text.toLocaleLowerCase().includes(term))
}

function CreationTime({
  iso,
  searchTerms
}: {
  iso: string
  searchTerms: readonly string[]
}): React.JSX.Element {
  return (
    <time dateTime={iso}>
      <SearchHighlight text={formatResourceDate(iso)} terms={searchTerms} />
    </time>
  )
}

function CardTitle({
  title,
  searchTerms
}: {
  title: string
  searchTerms: readonly string[]
}): React.JSX.Element {
  const containerRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [overflowing, setOverflowing] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    const text = textRef.current
    if (!container || !text) return
    const observer = new ResizeObserver(() => {
      setOverflowing(text.scrollWidth > container.clientWidth)
    })
    observer.observe(container)
    observer.observe(text)
    return () => observer.disconnect()
  }, [title])

  return (
    <span className="resource-card__title" ref={containerRef} data-overflowing={overflowing}>
      <span className="resource-card__title-text" ref={textRef}>
        <SearchHighlight text={title} terms={searchTerms} />
      </span>
      {overflowing && (
        <span className="resource-card__title-track" aria-hidden="true">
          <span>
            <SearchHighlight text={title} terms={searchTerms} />
          </span>
          <span>
            <SearchHighlight text={title} terms={searchTerms} />
          </span>
        </span>
      )}
    </span>
  )
}

export function ConversationCard({
  conversation,
  searchTerms,
  selected,
  connected,
  onSelect,
  onUpdate,
  onDelete
}: {
  conversation: Conversation
  searchTerms: ResourceSearchTerms
  selected: boolean
  connected: boolean
  onSelect: () => void
  onUpdate: (conversation: Conversation) => void
  onDelete: () => void
}): React.JSX.Element {
  const { preferences } = useGeneralPreferences()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [renaming, setRenaming] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const title = conversation.title || 'Untitled conversation'
  const pinLabel = `${conversation.pinned ? 'Unpin' : 'Pin'} ${title}`

  async function save(action: () => Promise<void>): Promise<void> {
    if (!connected || saving) return
    setError('')
    setSaving(true)
    try {
      await action()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }

  function togglePin(): Promise<void> {
    return save(async () => {
      onUpdate(
        await window.api.setConversationPinned(conversation.conversation_id, !conversation.pinned)
      )
    })
  }

  function openMenu(event: MouseEvent<HTMLLIElement>): void {
    const menu = menuRef.current
    if (!menu || renaming || menu.contains(event.target as Node)) return
    event.preventDefault()
    if (!connected || saving) return

    const trigger = event.currentTarget.querySelector<HTMLButtonElement>('.resource-card__main')
    trigger?.focus({ preventScroll: true })
    menu.showPopover()
    const { width, height } = menu.getBoundingClientRect()
    const card = event.currentTarget.getBoundingClientRect()
    const x = event.clientX || card.left
    const y = event.clientY || card.bottom
    menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - width - 6))}px`
    menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - height - 6))}px`
    menu.querySelector('button')?.focus({ preventScroll: true })
  }

  function removeConversation(): void {
    if (preferences.confirmDeletion && !window.confirm(`Delete “${title}”?`)) return
    void save(async () => {
      await window.api.deleteConversation(conversation.conversation_id)
      onDelete()
    })
  }

  function rename(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const nextTitle = String(new FormData(event.currentTarget).get('title') ?? '').trim()
    if (!nextTitle) {
      setError('Enter a conversation title.')
      return
    }
    void save(async () => {
      onUpdate(await window.api.renameConversation(conversation.conversation_id, nextTitle))
      setRenaming(false)
    })
  }

  return (
    <li
      className="resource-card resource-card--conversation"
      data-selected={selected}
      onContextMenu={openMenu}
    >
      <div className="resource-card__row">
        <button
          className="resource-card__main"
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
        >
          <CardTitle title={title} searchTerms={searchTerms.title} />
          <small>
            Created{' '}
            <CreationTime iso={conversation.created_at} searchTerms={searchTerms.createdAt} />
          </small>
        </button>
        <button
          className="icon-button resource-card__pin"
          type="button"
          aria-label={pinLabel}
          aria-pressed={conversation.pinned}
          data-tooltip={pinLabel}
          disabled={!connected || saving || renaming}
          onClick={() => void togglePin()}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path
              d="M7 3.5h6l-1 5 3 3v1H5v-1l3-3z"
              fill={conversation.pinned ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M10 12.5v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div
        ref={menuRef}
        popover="auto"
        className="resource-popup conversation-menu"
        role="group"
        aria-label="Conversation actions"
      >
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            setError('')
            setRenaming(true)
          }}
        >
          Rename
        </button>
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            void togglePin()
          }}
        >
          {conversation.pinned ? 'Unpin' : 'Pin'}
        </button>
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            removeConversation()
          }}
        >
          Delete
        </button>
      </div>
      {renaming && (
        <form
          className="resource-panel__form"
          onSubmit={rename}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !saving) {
              event.preventDefault()
              setRenaming(false)
              setError('')
            }
          }}
        >
          <fieldset disabled={saving || !connected}>
            <label>
              Title
              <input
                name="title"
                defaultValue={conversation.title}
                required
                maxLength={500}
                autoFocus
              />
            </label>
            <div className="resource-panel__form-actions">
              <button
                type="button"
                onClick={() => {
                  setRenaming(false)
                  setError('')
                }}
              >
                Cancel
              </button>
              <button type="submit">{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </fieldset>
        </form>
      )}
      {error && (
        <p className="resource-panel__message" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

function KnowledgeFiles({
  name,
  revision,
  busy,
  onRemove
}: {
  name: string
  revision: string
  busy: boolean
  onRemove: (file: KnowledgeFile) => void
}): React.JSX.Element {
  const [result, setResult] = useState<
    { revision: string; files: KnowledgeFile[] } | { revision: string; error: string }
  >()

  useEffect(() => {
    let current = true
    void window.api.listKnowledgeFiles(name).then(
      (files) => {
        if (current) setResult({ revision, files })
      },
      (error) => {
        if (current) setResult({ revision, error: errorMessage(error) })
      }
    )
    return () => {
      current = false
    }
  }, [name, revision])

  if (result?.revision !== revision) return <p role="status">Loading files…</p>
  if ('error' in result) return <p role="alert">{result.error}</p>
  if (!result.files.length) return <p>No files yet.</p>
  return (
    <ul className="resource-card__file-list" aria-label="Files" tabIndex={0}>
      {result.files.map((file) => (
        <li key={file.file_id} className="resource-card__file">
          <span>
            <span data-tooltip={file.file_name}>{file.file_name}</span>
            <small data-tooltip={file.file_id}>{file.file_id}</small>
          </span>
          <button
            className="resource-card__file-action resource-card__file-remove"
            type="button"
            disabled={busy}
            aria-label={`Remove ${file.file_name}`}
            data-tooltip={`Remove ${file.file_name}`}
            onClick={() => onRemove(file)}
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2.5 4.5h11M6 4.5V2.8h4v1.7M4 4.5l.6 8.7h6.8l.6-8.7M6.5 7v3.8M9.5 7v3.8" />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function KnowledgeCard({
  knowledge,
  searchTerms,
  expanded,
  connected,
  revision,
  ingestionRevision,
  onToggle,
  onUpdate,
  onDelete
}: {
  knowledge: Knowledge
  searchTerms: ResourceSearchTerms
  expanded: boolean
  connected: boolean
  revision: number
  ingestionRevision: number
  onToggle: () => void
  onUpdate: (knowledge: Knowledge) => void
  onDelete: () => void
}): React.JSX.Element {
  const { preferences } = useGeneralPreferences()
  const detailsId = useId()
  const [fileRevision, setFileRevision] = useState(0)
  const [removing, setRemoving] = useState(false)
  const [editingSummary, setEditingSummary] = useState(false)
  const [saving, setSaving] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)

  function openMenu(event: MouseEvent<HTMLLIElement>): void {
    const menu = menuRef.current
    if (!menu || menu.contains(event.target as Node)) return
    event.preventDefault()
    if (!connected || saving || removing || editingSummary) return
    event.currentTarget.querySelector<HTMLButtonElement>('.resource-card__main')?.focus()
    menu.showPopover()
    const { width, height } = menu.getBoundingClientRect()
    const card = event.currentTarget.getBoundingClientRect()
    menu.style.left = `${Math.max(6, Math.min(event.clientX || card.left, window.innerWidth - width - 6))}px`
    menu.style.top = `${Math.max(6, Math.min(event.clientY || card.bottom, window.innerHeight - height - 6))}px`
    menu.querySelector('button')?.focus()
  }

  async function deleteKnowledge(): Promise<void> {
    if (
      preferences.confirmDeletion &&
      !window.confirm(
        `Delete “${knowledge.name}” and its ingested files? Conversations referencing it will lose access to this source.`
      )
    )
      return
    setSaving(true)
    try {
      await window.api.deleteKnowledge(knowledge.name)
      onDelete()
    } catch (failure) {
      window.alert(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }

  async function saveSummary(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (saving || !connected) return
    const summary = String(new FormData(event.currentTarget).get('summary') ?? '')
    setSaving(true)
    setSummaryError('')
    try {
      onUpdate(await window.api.updateKnowledgeSummary(knowledge.name, summary))
      setEditingSummary(false)
    } catch (failure) {
      setSummaryError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }

  function refreshFiles(): void {
    setFileRevision((previous) => previous + 1)
  }

  async function removeFile(file: KnowledgeFile): Promise<void> {
    setRemoving(true)
    try {
      await window.api.removeKnowledgeFile(knowledge.name, file.file_id)
      refreshFiles()
    } catch (error) {
      window.alert(errorMessage(error))
    } finally {
      setRemoving(false)
    }
  }

  const revealDate =
    !expanded &&
    (matchesDate(formatResourceDate(knowledge.created_at), searchTerms.createdAt) ||
      matchesDate(knowledge.created_at, searchTerms.createdAt))
  return (
    <li className="resource-card resource-card--knowledge" onContextMenu={openMenu}>
      <button
        className="resource-card__main resource-card__disclosure"
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onToggle}
      >
        <span className="resource-card__knowledge-label">
          <CardTitle title={knowledge.name} searchTerms={searchTerms.title} />
          {knowledge.user_summary && (
            <small className="resource-card__summary">
              <SearchHighlight text={knowledge.user_summary} terms={searchTerms.summary} />
            </small>
          )}
          {revealDate && (
            <small>
              Created{' '}
              <CreationTime iso={knowledge.created_at} searchTerms={searchTerms.createdAt} />
            </small>
          )}
        </span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path
            d={expanded ? 'm4 10 4-4 4 4' : 'm4 6 4 4 4-4'}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>
      </button>
      <div className="resource-card__details" id={detailsId} hidden={!expanded} tabIndex={-1}>
        <p>
          Created <CreationTime iso={knowledge.created_at} searchTerms={searchTerms.createdAt} />
        </p>
        {expanded &&
          (connected ? (
            <>
              <details className="resource-card__files">
                <summary>Files</summary>
                <KnowledgeFiles
                  name={knowledge.name}
                  revision={`${revision}:${fileRevision}:${ingestionRevision}`}
                  busy={removing || saving}
                  onRemove={(file) => void removeFile(file)}
                />
              </details>
              <button
                className="resource-card__file-action resource-card__ingest"
                type="button"
                disabled={removing || saving}
                onClick={() => void window.api.openQuickAccess('ingestion', knowledge.name)}
              >
                Ingest
              </button>
            </>
          ) : (
            <p>Backend unavailable.</p>
          ))}
      </div>
      <div
        ref={menuRef}
        popover="auto"
        className="resource-popup conversation-menu"
        role="group"
        aria-label="Knowledge actions"
      >
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            setSummaryError('')
            setEditingSummary(true)
          }}
        >
          Edit summary
        </button>
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            void window.api.openQuickAccess('ingestion', knowledge.name)
          }}
        >
          Ingest
        </button>
        <button
          type="button"
          onClick={() => {
            menuRef.current?.hidePopover()
            void deleteKnowledge()
          }}
        >
          Delete
        </button>
      </div>
      {editingSummary && (
        <ResourceCreationDialog
          title="Edit summary"
          creating={saving}
          onClose={() => setEditingSummary(false)}
        >
          <form className="resource-panel__form" onSubmit={(event) => void saveSummary(event)}>
            <fieldset disabled={saving || !connected}>
              <label>
                Summary
                <textarea
                  name="summary"
                  defaultValue={knowledge.user_summary}
                  rows={5}
                  maxLength={32768}
                />
              </label>
              <div className="resource-panel__form-actions">
                <button type="button" onClick={() => setEditingSummary(false)}>
                  Cancel
                </button>
                <button type="submit">{saving ? 'Saving…' : 'Save'}</button>
              </div>
            </fieldset>
            {summaryError && <p role="alert">{summaryError}</p>}
          </form>
        </ResourceCreationDialog>
      )}
    </li>
  )
}
