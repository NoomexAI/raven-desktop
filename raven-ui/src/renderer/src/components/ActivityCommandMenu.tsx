import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEventHandler } from 'react'
import type { ActivityKind } from '../../../shared/activities'
import { notebookCommentPrefix } from '../../../shared/activity-notebook'
import { UiIcon } from './UiIcon'
import {
  activityCaretRect,
  activityEditorCommands,
  type ActivityEditorCommandKind,
  activityCommandAt,
  activityCommentsAllowed,
  sanitizeActivityText,
  type ActivityEditorBoundaryKey,
  type ActivityCommand
} from '../workspace/activity-editor'
import { ActivityInputGuide } from './ActivityAnnotations'

export function ActivityCommandMenu({
  value = '',
  onChange,
  onInsert,
  onComment,
  autoFocus = false,
  trailing = false,
  commentScoped = false,
  inputGuide = false,
  commentAllowed = true,
  hasPreviousLines = false,
  hasFollowingLines = false,
  caretRequest,
  onContextMenu,
  onBoundaryKey
}: {
  value?: string
  onChange?: (value: string, caret: number) => void
  onInsert: (kind: ActivityKind, command: ActivityCommand) => void
  onComment?: (command: ActivityCommand) => void
  autoFocus?: boolean
  trailing?: boolean
  commentScoped?: boolean
  inputGuide?: boolean
  commentAllowed?: boolean
  hasPreviousLines?: boolean
  hasFollowingLines?: boolean
  caretRequest?: { position: number; revision: number }
  onContextMenu?: MouseEventHandler<HTMLDivElement>
  onBoundaryKey?: (key: ActivityEditorBoundaryKey, caret: number) => void
}): React.JSX.Element {
  const input = useRef<HTMLTextAreaElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [command, setCommand] = useState<ActivityCommand>()
  const [anchor, setAnchor] = useState<DOMRect>()
  const [active, setActive] = useState(0)
  const id = useId()
  const commentPrefix = notebookCommentPrefix(value)
  const isComment = commentPrefix > 0
  const displayValue = value.slice(commentPrefix)
  const tools = (
    Object.entries(activityEditorCommands) as [
      ActivityEditorCommandKind,
      (typeof activityEditorCommands)[ActivityEditorCommandKind]
    ][]
  ).filter(
    ([kind, tool]) =>
      (kind !== 'comment' || (commentAllowed && !commentScoped && Boolean(onComment))) &&
      `${kind} ${tool.command} ${tool.label} ${tool.description}`
        .toLocaleLowerCase()
        .includes(command?.query.toLocaleLowerCase() ?? '')
  )
  const index = Math.min(active, Math.max(0, tools.length - 1))
  const requestedCaret = caretRequest
    ? Math.max(0, caretRequest.position - commentPrefix)
    : undefined
  const caretRevision = caretRequest?.revision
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
  }, [value, trailing, hasFollowingLines])
  useLayoutEffect(() => {
    if (requestedCaret === undefined || !input.current) return
    input.current.focus({ preventScroll: true })
    input.current.setSelectionRange(requestedCaret, requestedCaret)
  }, [requestedCaret, caretRevision])
  function updateCommand(field: HTMLTextAreaElement): void {
    const next =
      trailing && !isComment ? activityCommandAt(field.value, field.selectionStart) : undefined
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
  function insert(kind: ActivityEditorCommandKind): void {
    if (!trailing || !command) return
    if (kind === 'comment') onComment?.(command)
    else onInsert(kind, command)
    setCommand(undefined)
  }
  return (
    <div
      className="activity-editor__text-block"
      data-empty={value.length === 0}
      data-trailing={trailing}
      data-comment-line={isComment}
      data-comment-scoped={commentScoped}
      data-input-guide={inputGuide}
      data-following-lines={hasFollowingLines}
      onContextMenu={onContextMenu}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          input.current?.focus()
          input.current?.setSelectionRange(displayValue.length, displayValue.length)
        }
      }}
    >
      {inputGuide && <ActivityInputGuide />}
      {isComment && (
        <UiIcon name="comment" size={16} className="activity-editor__comment-input-icon" />
      )}
      <textarea
        ref={input}
        className="activity-editor__text"
        value={displayValue}
        data-comments={isComment}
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
          const field = event.currentTarget
          if (!isComment && field.value.startsWith('#')) {
            field.value = displayValue
            return
          }
          const raw = value.slice(0, commentPrefix) + field.value
          const caret = sanitizeActivityText(
            raw.slice(0, field.selectionStart + commentPrefix)
          ).length
          const text = sanitizeActivityText(raw)
          if (!activityCommentsAllowed(text, commentScoped, !commentAllowed)) {
            field.value = displayValue
            field.setSelectionRange(
              Math.max(0, Math.min(caret - commentPrefix, displayValue.length)),
              Math.max(0, Math.min(caret - commentPrefix, displayValue.length))
            )
            return
          }
          const displayedText = text.slice(commentPrefix)
          if (field.value !== displayedText) {
            field.value = displayedText
            field.setSelectionRange(
              Math.max(0, caret - commentPrefix),
              Math.max(0, caret - commentPrefix)
            )
          }
          onChange?.(text, caret)
          updateCommand(field)
        }}
        onSelect={(event) => {
          if (document.activeElement === event.currentTarget) updateCommand(event.currentTarget)
        }}
        onBlur={() => setCommand(undefined)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === '#' && !isComment && event.currentTarget.selectionStart === 0) {
            event.preventDefault()
            return
          }
          if (
            event.key === 'Backspace' &&
            isComment &&
            !displayValue &&
            event.currentTarget.selectionStart === event.currentTarget.selectionEnd
          ) {
            event.preventDefault()
            onChange?.('', 0)
            return
          }
          if (event.key === ' ' || event.key === 'Tab') {
            // Tab retains its normal focus-navigation behavior without inserting indentation.
            if (event.key === ' ' && !isComment) event.preventDefault()
            return
          }
          const field = event.currentTarget
          if (onBoundaryKey && field.selectionStart === field.selectionEnd) {
            const atStart = field.selectionStart === 0
            const atEnd = field.selectionStart === field.value.length
            const menuArrows =
              command && tools.length && (event.key === 'ArrowUp' || event.key === 'ArrowDown')
            const boundary =
              !menuArrows &&
              ((hasPreviousLines &&
                (event.key === 'ArrowUp' ||
                  (atStart && (event.key === 'ArrowLeft' || event.key === 'Backspace')))) ||
                (hasFollowingLines &&
                  (event.key === 'ArrowDown' ||
                    (atEnd && (event.key === 'ArrowRight' || event.key === 'Delete')))))
            if (boundary) {
              event.preventDefault()
              setCommand(undefined)
              onBoundaryKey(
                event.key as ActivityEditorBoundaryKey,
                isComment && atStart && (event.key === 'ArrowLeft' || event.key === 'Backspace')
                  ? 0
                  : field.selectionStart + commentPrefix
              )
              return
            }
          }
          if (!trailing || !command) return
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
