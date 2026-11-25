import type { ReactNode } from 'react'
import { Chevron } from './Chevron'
import { SearchHighlight } from './SearchHighlight'
import { ActivityIcon, type ActivityIconKind } from './ActivityIcon'

export function ActivityCardHeader({
  title,
  expanded,
  controls,
  onToggle,
  children,
  kind,
  status
}: {
  title: string
  expanded: boolean
  controls: string
  onToggle: () => void
  children: ReactNode
  kind: ActivityIconKind
  status?: ReactNode
}): React.JSX.Element {
  return (
    <header
      className="activity-card__header"
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest('button, [popover]'))
          onToggle()
      }}
    >
      <h3>
        <button
          className="activity-card__toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={controls}
          data-tooltip={title}
          onClick={onToggle}
        >
          <Chevron expanded={expanded} />
          <ActivityIcon kind={kind} size={20} className="activity-card__icon" />
          <span className="single-line-title">
            <SearchHighlight text={title} field="name" />
          </span>
        </button>
      </h3>
      {status}
      <div className="activity-card__controls">{children}</div>
    </header>
  )
}
