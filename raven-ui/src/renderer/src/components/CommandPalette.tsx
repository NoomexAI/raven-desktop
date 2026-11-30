import { useEffect, useId, useRef, useState } from 'react'

export function CommandPalette({
  commands
}: {
  commands: ReadonlyMap<string, () => void>
}): React.JSX.Element {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const search = query.trim().toLowerCase().replace(/ +/g, ' ')
  const matches = [...commands.keys()].filter((name) => name.toLowerCase().includes(search))
  const expanded = focused && matches.length > 0
  const activeCommand = matches[activeIndex]

  useEffect(
    () =>
      window.api.onFocusCommandPalette(() => {
        input.current?.focus()
        setFocused(true)
      }),
    []
  )

  function runCommand(name: string): void {
    input.current?.blur()
    commands.get(name)?.()
    setQuery('')
    setActiveIndex(0)
    setFocused(false)
  }

  return (
    <form
      className="title-bar__command"
      aria-label="Command palette"
      onSubmit={(event) => {
        event.preventDefault()
        if (expanded && activeCommand) runCommand(activeCommand)
      }}
    >
      <div className="title-bar__command-field">
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5" stroke="currentColor" strokeWidth="1.4" />
          <path d="m12 12 4.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <input
          ref={input}
          role="combobox"
          aria-label="Command"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && activeCommand ? `${listId}-${activeIndex}` : undefined}
          placeholder="Type a command, e.g. models"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onFocus={() => setFocused(true)}
          onClick={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            setActiveIndex(0)
          }}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            setActiveIndex(0)
            setFocused(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setQuery('')
              event.currentTarget.blur()
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
              event.preventDefault()
              setFocused(true)
              const step = event.key === 'ArrowDown' ? 1 : -1
              setActiveIndex((index) => (index + step + matches.length) % matches.length)
            }
          }}
        />
      </div>
      {expanded && (
        <ul id={listId} role="listbox" aria-label="Commands" className="title-bar__command-list">
          {matches.map((name, index) => (
            <li
              key={name}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runCommand(name)}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
