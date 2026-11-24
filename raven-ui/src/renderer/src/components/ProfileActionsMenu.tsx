import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { defaultProfileId, type Profile } from '../../../shared/profiles'

export function ProfileActionsMenu({
  profile,
  x,
  y,
  disabled,
  onRename,
  onDelete,
  onClose
}: {
  profile: Profile
  x: number
  y: number
  disabled: boolean
  onRename: () => void
  onDelete: () => void
  onClose: () => void
}): React.JSX.Element {
  const menuRef = useRef<HTMLDivElement>(null)
  const protectedProfile = profile.id === defaultProfileId
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    menu.showPopover()
    const { width, height } = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - width - 6))}px`
    menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - height - 6))}px`
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    return () => menu.hidePopover()
  }, [x, y, profile.id])
  return createPortal(
    <div
      ref={menuRef}
      className="resource-popup profile-actions-menu"
      popover="auto"
      role="menu"
      aria-label={`Actions for ${profile.name}`}
      onToggle={(event) => {
        if (event.newState === 'closed') onClose()
      }}
      onKeyDown={(event) => {
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
        )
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
        if (next !== undefined && buttons.length) {
          event.preventDefault()
          buttons[next].focus()
        }
      }}
    >
      <button
        type="button"
        role="menuitem"
        disabled={disabled || protectedProfile}
        onClick={() => {
          onClose()
          onRename()
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <path d="m12.5 3.5 4 4M4 12l9-9a2.1 2.1 0 0 1 3 3l-9 9-4 1z M3 18h14" />
        </svg>
        Rename
      </button>
      <button
        type="button"
        role="menuitem"
        data-danger
        disabled={disabled || protectedProfile}
        onClick={() => {
          onClose()
          onDelete()
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <path d="M3 5h14M7 5V3h6v2 M5 5l1 12h8l1-12 M8 8v6 M12 8v6" />
        </svg>
        Delete
      </button>
    </div>,
    document.body
  )
}
