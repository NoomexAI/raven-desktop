import { useId, useRef, useState, type KeyboardEvent } from 'react'

type FileCommand = {
  label: string
  run: () => void
  disabled?: boolean
}

export function FileMenu({ groups }: { groups: FileCommand[][] }): React.JSX.Element {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    const menu = event.currentTarget
    if (event.key === 'Tab') {
      menu.hidePopover()
      return
    }
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    let next: HTMLButtonElement | undefined
    if (event.key === 'ArrowDown') next = items[(current + 1) % items.length]
    if (event.key === 'ArrowUp') next = items[(current - 1 + items.length) % items.length]
    if (event.key === 'Home') next = items[0]
    if (event.key === 'End') next = items.at(-1)
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return
          event.preventDefault()
          popup.current?.showPopover()
        }}
      >
        File
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        className="resource-popup title-bar__file-menu"
        role="menu"
        aria-label="File"
        onBeforeToggle={(event) => {
          if (event.newState !== 'open' || !trigger.current) return
          const { left, bottom } = trigger.current.getBoundingClientRect()
          event.currentTarget.style.left = `${left}px`
          event.currentTarget.style.top = `${bottom + 4}px`
        }}
        onToggle={(event) => {
          const shown = event.newState === 'open'
          setOpen(shown)
          if (shown)
            event.currentTarget.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
        }}
        onKeyDown={navigate}
      >
        {groups.map((group, index) => (
          <div key={group[0].label} role="group">
            {index > 0 && <div className="title-bar__menu-divider" role="separator" />}
            {group.map(({ label, run, disabled }) => (
              <button
                type="button"
                key={label}
                role="menuitem"
                tabIndex={-1}
                disabled={disabled}
                onClick={() => {
                  popup.current?.hidePopover()
                  trigger.current?.focus()
                  run()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
