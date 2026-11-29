import type { ReactNode } from 'react'
import type { PackSelection } from '../../../shared/pack'
import type { PackWorkspace } from './usePack'
import './pack.css'

export function PackIcon(): React.JSX.Element {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3.5h14v4H3z M4.5 7.5v8a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-8 M8 10.5h4" />
    </svg>
  )
}

function SelectionBranch({
  title,
  selected,
  total,
  busy,
  onSelect,
  children
}: {
  title: string
  selected: number
  total: number
  busy: boolean
  onSelect: (checked: boolean) => void
  children: ReactNode
}): React.JSX.Element {
  const all = total > 0 && selected === total
  return (
    <section className="pack-group pack-branch">
      <label className="pack-branch__heading">
        <input
          type="checkbox"
          aria-label={`Select all ${title.toLowerCase()}`}
          checked={all}
          disabled={!total || busy}
          ref={(element) => {
            if (element) element.indeterminate = selected > 0 && !all
          }}
          onChange={(event) => onSelect(event.currentTarget.checked)}
        />
        <span className="pack-branch__title">{title}</span>
        <span className="pack-branch__count">
          {selected} / {total}
        </span>
      </label>
      <div className="pack-branch__children">{children}</div>
    </section>
  )
}

function SelectionGroup({
  title,
  items,
  field,
  model
}: {
  title: string
  items: { id: string; label: string }[]
  field: keyof PackSelection
  model: PackWorkspace
}): React.JSX.Element {
  const selected = model.selection[field]
  const selectedCount = items.filter((item) => selected.includes(item.id)).length
  return (
    <SelectionBranch
      title={title}
      selected={selectedCount}
      total={items.length}
      busy={model.busy}
      onSelect={(checked) =>
        model.setSelection((previous) => ({
          ...previous,
          [field]: checked ? items.map((item) => item.id) : []
        }))
      }
    >
      {items.length ? (
        <div className="pack-group__list">
          {items.map((item) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                disabled={model.busy}
                onChange={() =>
                  model.setSelection((previous) => ({
                    ...previous,
                    [field]: previous[field].includes(item.id)
                      ? previous[field].filter((id) => id !== item.id)
                      : [...previous[field], item.id]
                  }))
                }
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="pack-muted">None available</p>
      )}
    </SelectionBranch>
  )
}

export function PackPage({
  model,
  compact = false,
  onExpand
}: {
  model: PackWorkspace
  compact?: boolean
  onExpand?: () => void
}): React.JSX.Element {
  const count = Object.values(model.selection).reduce((total, items) => total + items.length, 0)
  const knowledges = model.catalog?.knowledges ?? []
  const conversations = model.catalog?.conversations ?? []
  const selectedData =
    knowledges.filter((item) => model.selection.knowledges.includes(item.id)).length +
    conversations.filter((item) => model.selection.conversations.includes(item.id)).length
  return (
    <div className={`pack-page${compact ? ' pack-page--compact' : ''}`}>
      <header className="pack-header">
        <h2>
          <PackIcon />
          Pack
        </h2>
        {onExpand && (
          <button
            className="pack-icon-button"
            type="button"
            aria-label="Open Pack in workspace"
            onClick={onExpand}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path d="M9 2h5v5 M14 2 7 9 M6 3H2v11h11v-4" />
            </svg>
          </button>
        )}
      </header>
      <div className="pack-body">
        <div className="pack-import-row">
          <p className="pack-muted">
            {compact
              ? 'Share a library, conversations, custom themes, or evidence in one Raven pack.'
              : 'Open a .raven pack to review its contents before importing. Packs can include knowledges, conversations with their activity history, custom themes, and JSON files such as exported retrieval evidence.'}
          </p>
          <button
            type="button"
            className="pack-button"
            disabled={model.busy || !!model.preview}
            onClick={() => void model.open()}
          >
            Import a pack…
          </button>
        </div>
        <div className="pack-create-heading">
          <h3>Create a pack</h3>
          <button
            type="button"
            className="pack-link"
            disabled={model.busy}
            onClick={() => void model.refresh()}
          >
            Refresh
          </button>
        </div>
        <p className="pack-muted">
          Choose from the active profile. Selected conversations include their history and saved
          timeline layout.
        </p>
        <SelectionBranch
          title="Data"
          selected={selectedData}
          total={knowledges.length + conversations.length}
          busy={model.busy}
          onSelect={(checked) =>
            model.setSelection((previous) => ({
              ...previous,
              knowledges: checked ? knowledges.map((item) => item.id) : [],
              conversations: checked ? conversations.map((item) => item.id) : []
            }))
          }
        >
          <SelectionGroup title="Knowledges" field="knowledges" items={knowledges} model={model} />
          <SelectionGroup
            title="Conversations"
            field="conversations"
            items={conversations}
            model={model}
          />
        </SelectionBranch>
        <SelectionGroup
          title="Custom themes"
          field="themes"
          items={model.catalog?.themes ?? []}
          model={model}
        />
        <SelectionGroup
          title="JSON files"
          field="json"
          items={model.attachments.map((file) => ({ id: file.id, label: file.name }))}
          model={model}
        />
        <button
          className="pack-link"
          type="button"
          disabled={model.busy}
          onClick={() => void model.addJson()}
        >
          + Add JSON files
        </button>
        <p className="pack-muted pack-note">
          Settings, operation history, and appearance preferences are excluded. Data packing briefly
          restarts the backend; models may need to be applied again.
        </p>
        <div className="pack-actions">
          <button
            className="pack-button pack-button--primary"
            aria-busy={model.busy}
            disabled={!count || model.busy || !model.catalog}
            onClick={() => void model.export()}
          >
            {model.busy && <span className="status-bar__activity" aria-hidden="true" />}
            {model.busy ? 'Working…' : `Create pack${count ? ` · ${count}` : ''}`}
          </button>
        </div>
        {model.error && (
          <p role="alert" className="pack-error">
            {model.error}
          </p>
        )}
        {model.message && (
          <p role="status" className="pack-message">
            {model.message}
          </p>
        )}
      </div>
    </div>
  )
}
