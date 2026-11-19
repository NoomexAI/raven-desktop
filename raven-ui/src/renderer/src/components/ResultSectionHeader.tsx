import type { ReactNode } from 'react'

export function ResultSectionHeader({
  title,
  controls,
  expanded,
  onToggle,
  description,
  toolbar,
  count,
  children
}: {
  title: string
  controls: string
  expanded: boolean
  onToggle: () => void
  description?: string
  toolbar?: ReactNode
  count?: number
  children?: ReactNode
}): React.JSX.Element {
  return (
    <header className="retrieval-disclosure__header">
      <div className="retrieval-disclosure__header-row">
        <h3>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={controls}
            onClick={onToggle}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <path d={expanded ? 'm3 6 5 5 5-5' : 'm6 3 5 5-5 5'} />
            </svg>
            <span className="retrieval-disclosure__title">{title}</span>
            {count !== undefined && <span className="retrieval-disclosure__count">{count}</span>}
          </button>
        </h3>
        {children}
      </div>
      {expanded && description && (
        <p className="retrieval-page__muted retrieval-disclosure__description">{description}</p>
      )}
      {expanded && toolbar}
    </header>
  )
}
