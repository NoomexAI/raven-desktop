import { useLayoutEffect, useRef, useState, type MouseEventHandler } from 'react'
import { Chevron } from './Chevron'
import { UiIcon } from './UiIcon'
import { timelineCommentText } from '../../../shared/timeline'
import { toolScrollBoundary } from '../workspace/timeline-scroll-lock'

export function TimelineCommentHeading({
  text,
  expanded,
  onToggle,
  onEdit,
  onContextMenu,
  hidden = false
}: {
  text: string
  expanded: boolean
  onToggle: () => void
  onEdit?: () => void
  onContextMenu?: MouseEventHandler<HTMLButtonElement>
  hidden?: boolean
}): React.JSX.Element {
  const content = timelineCommentText(text)
  return (
    <button
      type="button"
      className="timeline-editor__comment-heading"
      data-history-entry
      hidden={hidden}
      aria-expanded={expanded}
      aria-label={content || 'Comment'}
      onClick={onToggle}
      onDoubleClick={onEdit}
      onContextMenu={onContextMenu}
      data-tooltip={content || 'Comment'}
    >
      <UiIcon name="comment" size={16} className="timeline-editor__comment-marker" />
      {expanded ? (
        <span className="single-line-title">{content || 'Comment'}</span>
      ) : (
        <span className="timeline-editor__comment-full">{content || 'Comment'}</span>
      )}
      <Chevron size={14} expanded={expanded} />
    </button>
  )
}

export function TimelineCommentEditor({
  text,
  onSave,
  onCancel
}: {
  text: string
  onSave: (text: string) => void
  onCancel: () => void
}): React.JSX.Element {
  const [value, setValue] = useState(() => timelineCommentText(text))
  const input = useRef<HTMLTextAreaElement>(null)
  const finished = useRef(false)
  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
    // Wait for the textarea to resize and any timeline scroll lock to clear.
    const frame = requestAnimationFrame(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth'
      const panel = field.closest<HTMLElement>('.workspace-tabs__panel')
      if (!panel) {
        field.scrollIntoView({ block: 'center', behavior })
        return
      }
      const headerHeight = panel.querySelector<HTMLElement>('.timeline__header')?.offsetHeight ?? 0
      const availableHeight = panel.clientHeight - headerHeight
      const inset = headerHeight + Math.max(0, (availableHeight - field.offsetHeight) / 2)
      panel.scrollTo({ top: toolScrollBoundary(panel, field, inset), behavior })
    })
    return () => cancelAnimationFrame(frame)
  }, [])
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
  }, [value])
  function finish(cancel = false): void {
    if (finished.current) return
    finished.current = true
    if (cancel) onCancel()
    else onSave(value)
  }
  return (
    <div className="timeline-editor__comment-edit">
      <UiIcon name="comment" size={16} className="timeline-editor__comment-marker" />
      <textarea
        ref={input}
        className="timeline-editor__text"
        data-comments="true"
        aria-label="Edit comment"
        rows={1}
        maxLength={100_000}
        value={value}
        onChange={(event) => setValue(event.target.value.replace(/\r\n?|\n/g, ' '))}
        onBlur={() => finish()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            finish(event.key === 'Escape')
          }
        }}
      />
    </div>
  )
}

export function TimelineSpacer({
  lines,
  hidden = false,
  onActivate,
  lastInput = false,
  commentScoped = false,
  inputGuide = false,
  text
}: {
  lines: number
  hidden?: boolean
  onActivate?: () => void
  lastInput?: boolean
  commentScoped?: boolean
  inputGuide?: boolean
  text?: string
}): React.JSX.Element {
  return (
    <div
      className="timeline-editor__spacer"
      style={{ height: `${lines * 1.8}em` }}
      hidden={hidden}
      data-editable={Boolean(onActivate)}
      data-last-input={lastInput}
      data-comment-scoped={commentScoped}
      data-input-guide={inputGuide}
      aria-hidden={onActivate ? undefined : true}
      role={onActivate ? 'button' : undefined}
      tabIndex={onActivate ? 0 : undefined}
      aria-label={onActivate ? 'Edit input line' : undefined}
      onMouseDown={
        onActivate
          ? (event) => {
              event.preventDefault()
              onActivate()
            }
          : undefined
      }
      onKeyDown={
        onActivate
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onActivate()
              }
            }
          : undefined
      }
    >
      {inputGuide && <TimelineInputGuide />}
      {text}
    </div>
  )
}

export function TimelineInputGuide(): React.JSX.Element {
  return <span className="timeline-editor__input-guide" aria-hidden="true" />
}
