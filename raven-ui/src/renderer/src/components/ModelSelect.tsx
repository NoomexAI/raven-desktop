import { useId, useRef, useState } from 'react'
import { Chevron } from './Chevron'

export function ModelSelect<T extends string>({
  label,
  description,
  name,
  value,
  options,
  placeholder,
  searchable = false,
  onChange
}: {
  label: string
  description?: string
  name?: string
  value: T
  options: readonly { value: T; label: string }[]
  placeholder?: string
  searchable?: boolean
  onChange: (value: T) => void
}): React.JSX.Element {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = options.find((option) => option.value === value)
  const term = query.trim().toLowerCase()
  const visible = term
    ? options.filter((option) => option.label.toLowerCase().includes(term))
    : options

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
    if (searchable) {
      menu.querySelector('input')?.focus({ preventScroll: true })
      return
    }
    const option =
      menu.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
      menu.querySelector<HTMLButtonElement>('button')
    option?.focus({ preventScroll: true })
    option?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="model-select">
      <span className="model-select__label">
        <span id={`${id}-label`}>{label}</span>
        {description && <small id={`${id}-description`}>{description}</small>}
      </span>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        className="model-select__trigger"
        type="button"
        id={id}
        ref={trigger}
        data-picker-for={name}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={description ? `${id}-description` : undefined}
        aria-controls={`${id}-menu`}
        aria-expanded={open}
        popoverTarget={`${id}-menu`}
      >
        <span id={`${id}-value`}>
          {selected?.label ?? (value ? `${value} (unavailable)` : placeholder)}
        </span>
        <Chevron size={14} />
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
          else setQuery('')
        }}
        onKeyDown={(event) => {
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
          if (!buttons.length) return
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'ArrowDown'
              ? (current + 1) % buttons.length
              : event.key === 'ArrowUp'
                ? current < 0
                  ? buttons.length - 1
                  : (current + buttons.length - 1) % buttons.length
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
        {searchable && (
          <div className="model-select__search">
            <input
              type="search"
              aria-label={`Search ${label.toLowerCase()} options`}
              placeholder="Search…"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  popup.current?.querySelector<HTMLButtonElement>('button')?.click()
                }
                if (event.key === 'Home' || event.key === 'End') event.stopPropagation()
              }}
            />
          </div>
        )}
        {!visible.length && <p>{term ? 'No matches' : 'No options available'}</p>}
        {visible.map((option) => (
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
