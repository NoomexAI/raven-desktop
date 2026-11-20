import { useEffect, useRef, useState, type RefObject } from 'react'

export function NavigationMatchNavigation({
  container,
  revision
}: {
  container: RefObject<HTMLDivElement | null>
  revision: unknown
}): React.JSX.Element {
  const [position, setPosition] = useState({ active: 0, total: 0 })
  const active = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      active.current?.removeAttribute('data-current-match')
      active.current = null
      setPosition({
        active: 0,
        total: container.current?.querySelectorAll('.file-sections mark').length ?? 0
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [container, revision])

  function move(direction: number): void {
    const matches = Array.from(
      container.current?.querySelectorAll<HTMLElement>('.file-sections mark') ?? []
    )
    if (!matches.length) return
    const index = active.current ? matches.indexOf(active.current) : -1
    const next =
      index < 0
        ? direction > 0
          ? 0
          : matches.length - 1
        : (index + direction + matches.length) % matches.length
    active.current?.removeAttribute('data-current-match')
    active.current = matches[next]
    active.current.setAttribute('data-current-match', 'true')
    active.current.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setPosition({ active: next + 1, total: matches.length })
  }
  return (
    <div
      className="navigation-tool__match-navigation"
      role="group"
      aria-label="Search match navigation"
    >
      <span aria-live="polite">
        {position.active} / {position.total}
      </span>
      <button
        type="button"
        disabled={!position.total}
        aria-label="Previous match"
        data-tooltip="Previous match"
        onClick={() => move(-1)}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          <path d="M8 13V3m-4 4 4-4 4 4" />
        </svg>
      </button>
      <button
        type="button"
        disabled={!position.total}
        aria-label="Next match"
        data-tooltip="Next match"
        onClick={() => move(1)}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
        >
          <path d="M8 3v10m-4-4 4 4 4-4" />
        </svg>
      </button>
    </div>
  )
}
