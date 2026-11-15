import { useId, useRef, useState } from 'react'

export function ModelSelect<T extends string>({
  label,
  name,
  value,
  options,
  placeholder,
  onChange
}: {
  label: string
  name?: string
  value: T
  options: readonly { value: T; label: string }[]
  placeholder?: string
  onChange: (value: T) => void
}): React.JSX.Element {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.value === value)

  function position(): void {
    if (!trigger.current || !popup.current) return
    const menu = popup.current
    const anchor = trigger.current.getBoundingClientRect()
    const below = window.innerHeight - anchor.bottom - 10
    const above = anchor.top - 10
    menu.style.width = `${anchor.width}px`
    menu.style.left = `${anchor.left}px`
    menu.style.maxHeight = `${Math.max(0, Math.min(280, Math.max(above, below)))}px`
    const height = menu.getBoundingClientRect().height
    menu.style.top = `${height <= below || below >= above ? anchor.bottom + 4 : anchor.top - height - 4}px`
    const option =
      menu.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
      menu.querySelector<HTMLButtonElement>('button')
    option?.focus({ preventScroll: true })
    option?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="model-select">
      <label htmlFor={id} id={`${id}-label`}>
        {label}
      </label>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        className="model-select__trigger"
        type="button"
        id={id}
        ref={trigger}
        data-picker-for={name}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-controls={`${id}-menu`}
        aria-expanded={open}
        popoverTarget={`${id}-menu`}
      >
        <span id={`${id}-value`}>
          {selected?.label ?? (value ? `${value} (unavailable)` : placeholder)}
        </span>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      <div
        className="resource-popup model-select__menu"
        id={`${id}-menu`}
        ref={popup}
        popover="auto"
        role="group"
        aria-labelledby={`${id}-label`}
        onToggle={(event) => {
          const isOpen = event.newState === 'open'
          setOpen(isOpen)
          if (isOpen) position()
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
          if (!buttons.length) return
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'ArrowDown'
              ? (current + 1) % buttons.length
              : event.key === 'ArrowUp'
                ? (current + buttons.length - 1) % buttons.length
                : event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? buttons.length - 1
                    : undefined
          if (next === undefined) return
          event.preventDefault()
          buttons[next].focus()
        }}
      >
        {!options.length && <p>No options available</p>}
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="model-select__option"
            aria-pressed={option.value === value}
            onClick={() => {
              onChange(option.value)
              popup.current?.hidePopover()
              trigger.current?.focus()
            }}
          >
            <span>{option.label}</span>
            {option.value === value && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
