import { useEffect, useId, useRef, useState } from 'react'
import './search-field.css'

const labels = {
  all: 'All',
  title: 'Title',
  summary: 'Summary',
  createdAt: 'Created At',
  readOnly: 'Read-only'
} as const

export type SearchFieldFilterValue = keyof typeof labels
const fields: SearchFieldFilterValue[] = ['all', 'title', 'summary', 'createdAt', 'readOnly']
const fieldIcons: Record<SearchFieldFilterValue, string> = {
  all: 'M3 5h14M5.5 10h9M8 15h4',
  title: 'M4.5 5h11M10 5v10M7.5 15h5',
  summary: 'M4 5h12M4 8.5h12M4 12h12M4 15.5h7',
  readOnly: 'M6 9V6a4 4 0 0 1 8 0v3M5 9h10v8H5zM10 12v2',
  createdAt:
    'M5 5h10a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5ZM7 3.5v3M13 3.5v3M3.5 9h13'
}

export type FieldFilterOption<Value extends string> = { value: Value; label: string; icon?: string }

export function FieldFilterMenu<Value extends string>({
  value,
  options,
  onChange,
  label: filterLabel = 'Filter by field',
  menuClassName = '',
  disabled = false
}: {
  value: Value
  options: readonly FieldFilterOption<Value>[]
  onChange: (value: Value) => void
  label?: string
  menuClassName?: string
  disabled?: boolean
}): React.JSX.Element {
  const menuId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const selected = options.find((option) => option.value === value)
  const label = selected?.label ?? 'All'
  useEffect(() => {
    if (disabled && menuRef.current?.matches(':popover-open')) menuRef.current.hidePopover()
  }, [disabled])

  function positionMenu(): void {
    const menu = menuRef.current
    const button = triggerRef.current
    if (!menu || !button) return
    const anchor = button.getBoundingClientRect()
    const { width, height } = menu.getBoundingClientRect()
    const top = anchor.bottom + 4
    menu.style.left = `${Math.max(6, anchor.right - width)}px`
    menu.style.top = `${top + height <= window.innerHeight - 6 ? top : Math.max(6, anchor.top - height - 4)}px`
    menu.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
  }

  return (
    <>
      <button
        ref={triggerRef}
        className="icon-button resource-panel__filter"
        type="button"
        disabled={disabled}
        aria-label={`${filterLabel}: ${label}`}
        aria-controls={menuId}
        aria-expanded={open}
        data-tooltip={`${filterLabel}: ${label}`}
        data-active={value !== 'all'}
        popoverTarget={menuId}
      >
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path
            d={selected?.icon ?? fieldIcons.all}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <div
        className={`resource-popup resource-popup--filter ${menuClassName}`}
        id={menuId}
        ref={menuRef}
        popover="auto"
        role="group"
        aria-label={filterLabel}
        onToggle={(event) => {
          const isOpen = event.newState === 'open'
          setOpen(isOpen)
          if (isOpen) positionMenu()
        }}
      >
        {options.map((field) => (
          <button
            key={field.value}
            type="button"
            disabled={disabled}
            aria-pressed={value === field.value}
            onClick={() => {
              if (disabled) return
              onChange(field.value)
              menuRef.current?.hidePopover()
              triggerRef.current?.focus()
            }}
          >
            {field.label}
            {value === field.value && (
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="m3.5 8 3 3 6-6" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            )}
          </button>
        ))}
      </div>
    </>
  )
}

export function SearchFieldFilter({
  value,
  includeSummary,
  includeReadOnly = false,
  onChange
}: {
  value: SearchFieldFilterValue
  includeSummary: boolean
  includeReadOnly?: boolean
  onChange: (value: SearchFieldFilterValue) => void
}): React.JSX.Element {
  return (
    <FieldFilterMenu
      value={value}
      onChange={onChange}
      options={fields
        .filter((field) => includeSummary || field !== 'summary')
        .filter((field) => includeReadOnly || field !== 'readOnly')
        .map((field) => ({ value: field, label: labels[field], icon: fieldIcons[field] }))}
    />
  )
}
