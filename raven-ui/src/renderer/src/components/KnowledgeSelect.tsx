import { useId, useState } from 'react'
import type { Knowledge } from '../../../shared/backend'
import { Chevron } from './Chevron'

export function KnowledgeSelect({
  value,
  options,
  onChange
}: {
  value: string
  options: Knowledge[]
  onChange: (value: string) => void
}): React.JSX.Element {
  const id = useId()
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const term = query.trim().toLocaleLowerCase()
  const visible = options.filter(({ name }) => name.toLocaleLowerCase().includes(term))

  function choose(name: string): void {
    onChange(name)
    setEditing(false)
    setQuery(name)
  }

  return (
    <div className="knowledge-select">
      <label htmlFor={id}>Knowledge</label>
      <div className="knowledge-select__field">
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={editing}
          aria-controls={editing ? `${id}-options` : undefined}
          aria-activedescendant={
            editing && visible[activeIndex] ? `${id}-${activeIndex}` : undefined
          }
          value={editing ? query : value}
          placeholder="Search knowledges"
          autoComplete="off"
          onFocus={() => {
            setEditing(true)
            setQuery(value)
            setActiveIndex(0)
          }}
          onClick={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            setActiveIndex(0)
            setEditing(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              setEditing(false)
            }
            if (event.key === 'Enter') {
              event.preventDefault()
              if (editing && visible[activeIndex]) choose(visible[activeIndex].name)
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && visible.length) {
              event.preventDefault()
              setEditing(true)
              const step = event.key === 'ArrowDown' ? 1 : -1
              setActiveIndex((current) => (current + step + visible.length) % visible.length)
            }
          }}
        />
        <Chevron size={14} />
      </div>
      {editing && (
        <ul id={`${id}-options`} role="listbox" className="knowledge-select__options">
          {visible.map(({ name }, index) => (
            <li
              key={name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(name)}
            >
              {name}
            </li>
          ))}
          {!visible.length && <li role="presentation">No matching knowledges.</li>}
        </ul>
      )}
    </div>
  )
}
