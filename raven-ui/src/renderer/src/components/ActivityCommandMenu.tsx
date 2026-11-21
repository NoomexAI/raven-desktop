import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { activityTools, type ActivityKind } from '../../../shared/activities'
import {
  activityCaretRect,
  activityCommandAt,
  type ActivityCommand
} from '../workspace/activity-editor'

export function ActivityCommandMenu({
  value = '',
  onChange,
  onInsert,
  autoFocus = false,
  trailing = false
}: {
  value?: string
  onChange?: (value: string) => void
  onInsert: (kind: ActivityKind, command: ActivityCommand) => void
  autoFocus?: boolean
  trailing?: boolean
}): React.JSX.Element {
  const input = useRef<HTMLTextAreaElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [command, setCommand] = useState<ActivityCommand>()
  const [anchor, setAnchor] = useState<DOMRect>()
  const [active, setActive] = useState(0)
  const id = useId()
  const tools = (
    Object.entries(activityTools) as [ActivityKind, (typeof activityTools)[ActivityKind]][]
  ).filter(([kind, tool]) =>
    `${kind} ${tool.command} ${tool.label} ${tool.description}`
      .toLocaleLowerCase()
      .includes(command?.query.toLocaleLowerCase() ?? '')
  )
  const index = Math.min(active, Math.max(0, tools.length - 1))
  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    const resize = (): void => {
      field.style.height = '0px'
      field.style.height = `${field.scrollHeight}px`
    }
    resize()
    let width = field.clientWidth
    const observer = new ResizeObserver(() => {
      if (field.clientWidth !== width) {
        width = field.clientWidth
        resize()
      }
    })
    observer.observe(field)
    return () => observer.disconnect()
  }, [value, trailing])
  function updateCommand(field: HTMLTextAreaElement): void {
    const next = trailing ? activityCommandAt(field.value, field.selectionStart) : undefined
    setCommand(next)
    setActive(0)
    if (next) setAnchor(activityCaretRect(field))
  }
  useEffect(() => {
    const popup = menu.current
    if (!trailing || !command || !anchor || !popup) return
    popup.showPopover()
    const position = (): void => {
      const field = input.current
      if (!field) return
      const caret = activityCaretRect(field)
      const below = window.innerHeight - caret.bottom - 12
      const above = caret.top - 12
      const width = Math.min(360, Math.max(240, field.clientWidth), window.innerWidth - 24)
      popup.style.width = `${width}px`
      popup.style.maxHeight = `${Math.max(0, Math.min(320, Math.max(above, below)))}px`
      popup.style.left = `${Math.max(12, Math.min(caret.left, window.innerWidth - width - 12))}px`
      const height = popup.getBoundingClientRect().height
      popup.style.top = `${height <= below || below >= above ? caret.bottom + 6 : caret.top - height - 6}px`
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      popup.hidePopover()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [trailing, command, anchor, tools.length])
  useEffect(() => {
    menu.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  function insert(kind: ActivityKind): void {
    if (!trailing || !command) return
    onInsert(kind, command)
    setCommand(undefined)
  }
  return (
    <div
      className="activity-editor__text-block"
      data-empty={value.length === 0}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          input.current?.focus()
          input.current?.setSelectionRange(value.length, value.length)
        }
      }}
    >
      <textarea
        ref={input}
        className="activity-editor__text"
        value={value}
        rows={1}
        autoFocus={autoFocus}
        aria-label="Activity editor"
        role="combobox"
        aria-multiline="true"
        aria-autocomplete="list"
        aria-expanded={trailing && Boolean(command)}
        aria-controls={id}
        aria-activedescendant={trailing && command && tools.length ? `${id}-${index}` : undefined}
        spellCheck={false}
        onChange={(event) => {
          onChange?.(event.currentTarget.value)
          updateCommand(event.currentTarget)
        }}
        onSelect={(event) => {
          if (document.activeElement === event.currentTarget) updateCommand(event.currentTarget)
        }}
        onBlur={() => setCommand(undefined)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !trailing || !command) return
          if (event.key === 'Escape') {
            event.preventDefault()
            setCommand(undefined)
          }
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && tools.length) {
            event.preventDefault()
            setActive((index + (event.key === 'ArrowDown' ? 1 : -1) + tools.length) % tools.length)
          }
          if (event.key === 'Enter' && !event.shiftKey && tools[index]) {
            event.preventDefault()
            insert(tools[index][0])
          }
        }}
      />
      {trailing && command && (
        <div
          className="activity-command__menu"
          ref={menu}
          popover="manual"
          role="listbox"
          id={id}
          aria-label="Activity tools"
        >
          {!tools.length && <p className="activity-muted">No matching tools.</p>}
          {tools.map(([kind, tool], position) => (
            <button
              key={kind}
              type="button"
              role="option"
              id={`${id}-${position}`}
              aria-selected={position === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(kind)}
              onMouseEnter={() => setActive(position)}
            >
              <span>/{tool.command}</span>
              <small>{tool.description}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
