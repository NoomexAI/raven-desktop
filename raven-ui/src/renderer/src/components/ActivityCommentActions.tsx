import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { ActivityCommentLocation } from '../workspace/activity-comments'

export type ActivityCommentTarget = {
  location: ActivityCommentLocation
  text: string
  x: number
  y: number
}

export function ActivityCommentActions({
  target,
  onEdit,
  onDelete,
  onClose
}: {
  target: ActivityCommentTarget
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}): React.JSX.Element {
  const menu = useRef<HTMLDivElement>(null)
  const choosing = useRef(false)
  useLayoutEffect(() => {
    const element = menu.current
    if (!element) return
    element.showPopover()
    const { width, height } = element.getBoundingClientRect()
    element.style.left = `${Math.max(6, Math.min(target.x, window.innerWidth - width - 6))}px`
    element.style.top = `${Math.max(6, Math.min(target.y, window.innerHeight - height - 6))}px`
    element.querySelector('button')?.focus({ preventScroll: true })
    return () => element.hidePopover()
  }, [target.x, target.y])

  return createPortal(
    <div
      ref={menu}
      popover="auto"
      className="resource-popup activity-comment-menu"
      role="menu"
      aria-label="Comment actions"
      onToggle={(event) => {
        if (event.newState === 'closed' && event.currentTarget.isConnected && !choosing.current)
          onClose()
      }}
      onKeyDown={(event) => {
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const next =
          event.key === 'ArrowDown'
            ? (current + 1) % buttons.length
            : event.key === 'ArrowUp'
              ? (current - 1 + buttons.length) % buttons.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : undefined
        if (next !== undefined) {
          event.preventDefault()
          buttons[next].focus()
        }
      }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          choosing.current = true
          // Close the popover before focusing the inline editor.
          menu.current?.hidePopover()
          onEdit()
          onClose()
        }}
      >
        Edit
      </button>
      <button
        type="button"
        role="menuitem"
        data-danger
        onClick={() => {
          choosing.current = true
          onDelete()
          onClose()
        }}
      >
        Delete
      </button>
    </div>,
    document.body
  )
}
