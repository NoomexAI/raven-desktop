import type { ReactNode } from 'react'
import { Chevron } from './Chevron'
import { SearchHighlight } from './SearchHighlight'

export function ActivityCardHeader({
  title,
  expanded,
  controls,
  onToggle,
  children
}: {
  title: string
  expanded: boolean
  controls: string
  onToggle: () => void
  children: ReactNode
}): React.JSX.Element {
  return (
    <header
      className="activity-card__header"
      onClick={(event) => {
        if (event.target instanceof Element && !event.target.closest('button')) onToggle()
      }}
    >
      <h3>
        <button
          className="activity-card__toggle"
          type="button"
          aria-expanded={expanded}
          aria-controls={controls}
          onClick={onToggle}
        >
          <Chevron expanded={expanded} />
          <span>
            <SearchHighlight text={title} field="name" />
          </span>
        </button>
      </h3>
      {children}
    </header>
  )
}
