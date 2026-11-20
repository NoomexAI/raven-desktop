import { useId, useRef, useState } from 'react'
import type { Conversation } from '../../../shared/backend'
import { Chevron } from './Chevron'

export function ActivityScopeView({ scope }: { scope: Conversation['scope'] }): React.JSX.Element {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <div className="activity-scope">
      <button
        type="button"
        ref={trigger}
        popoverTarget={id}
        aria-controls={id}
        aria-expanded={open}
      >
        Scope <Chevron size={14} />
      </button>
      <div
        className="activity-scope__menu resource-popup"
        ref={popup}
        id={id}
        popover="auto"
        onToggle={(event) => {
          const opened = event.newState === 'open'
          setOpen(opened)
          if (!opened || !popup.current || !trigger.current) return
          const rect = trigger.current.getBoundingClientRect()
          const menu = popup.current
          menu.style.width = `${Math.min(360, window.innerWidth - 24)}px`
          menu.style.left = `${Math.max(12, Math.min(rect.right - menu.getBoundingClientRect().width, window.innerWidth - menu.getBoundingClientRect().width - 12))}px`
          menu.style.top = `${rect.bottom + 6}px`
          menu.style.maxHeight = `${Math.max(0, Math.min(300, window.innerHeight - rect.bottom - 18))}px`
        }}
      >
        <ul aria-label="Conversation scope">
          {scope.selections.length ? (
            scope.selections.map((item, index) => (
              <li key={index}>
                {item.knowledge_name}
                {(item.file_name || item.file_id) && (
                  <span> / {item.file_name ?? item.file_id}</span>
                )}
              </li>
            ))
          ) : (
            <li>Entire knowledge base</li>
          )}
        </ul>
      </div>
    </div>
  )
}
