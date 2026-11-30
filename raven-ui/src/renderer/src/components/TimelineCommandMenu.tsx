import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEventHandler } from 'react'
import type { ActivityKind } from '../../../shared/activities'
import { timelineCommentPrefix } from '../../../shared/timeline'
import { UiIcon } from './UiIcon'
import {
  timelineCaretRect,
  timelineEditorCommands,
  type TimelineEditorCommandKind,
  timelineCommandAt,
  timelineCommandMatch,
  timelineCommentsAllowed,
  sanitizeTimelineText,
  type TimelineEditorBoundaryKey,
  type TimelineCommand
} from '../workspace/timeline-editor'
import { TimelineInputGuide } from './TimelineAnnotations'
import { positionTooltip } from './tooltip-position'

export function TimelineCommandMenu({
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
  onInsert: (kind: ActivityKind, command: TimelineCommand) => void
  onComment?: (command: TimelineCommand) => void
  autoFocus?: boolean
  trailing?: boolean
  commentScoped?: boolean
  inputGuide?: boolean
  commentAllowed?: boolean
  hasPreviousLines?: boolean
  hasFollowingLines?: boolean
  caretRequest?: { position: number; revision: number }
  onContextMenu?: MouseEventHandler<HTMLDivElement>
  onBoundaryKey?: (key: TimelineEditorBoundaryKey, caret: number) => void
}): React.JSX.Element {
  const input = useRef<HTMLTextAreaElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [command, setCommand] = useState<TimelineCommand>()
  const [invalidCommand, setInvalidCommand] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()
  const commentPrefix = timelineCommentPrefix(value)
  const isComment = commentPrefix > 0
  const displayValue = value.slice(commentPrefix)
  const availableTools = (
    Object.entries(timelineEditorCommands) as [
      TimelineEditorCommandKind,
      (typeof timelineEditorCommands)[TimelineEditorCommandKind]
    ][]
  ).filter(
    ([kind]) => kind !== 'comment' || (commentAllowed && !commentScoped && Boolean(onComment))
  )
  const tools = command
    ? availableTools
        .map((tool) => ({ tool, start: timelineCommandMatch(tool[1].label, command.query) }))
        .filter(({ start }) => start >= 0)
        .sort((left, right) => left.start - right.start)
        .map(({ tool }) => tool)
    : []
  const showSuggestions = trailing && !isComment && !!command && !invalidCommand
  const showValidation = trailing && !isComment && invalidCommand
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
      trailing && !isComment ? timelineCommandAt(field.value, field.selectionStart) : undefined
    setCommand(next)
    setActive(0)
  }
  useEffect(() => {
    const popup = menu.current
    if ((!showSuggestions && !showValidation) || !popup) return
    popup.showPopover()
    const position = (): void => {
      const field = input.current
      if (!field) return
      const caret = timelineCaretRect(field)
      if (showValidation) {
        positionTooltip(popup, caret.left + 16, caret.bottom, caret.top)
        return
      }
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
  }, [showSuggestions, showValidation, command, tools.length])
  useEffect(() => {
    menu.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  function insert(kind: TimelineEditorCommandKind, selection = command): void {
    if (!trailing || !selection) return
    if (kind === 'comment') onComment?.(selection)
    else onInsert(kind, selection)
    setCommand(undefined)
    setInvalidCommand(false)
  }
  return (
    <div
      className="timeline-editor__text-block"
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
      {inputGuide && <TimelineInputGuide />}
      {isComment && (
        <UiIcon name="comment" size={16} className="timeline-editor__comment-input-icon" />
      )}
      <textarea
        ref={input}
        className="timeline-editor__text"
        value={displayValue}
        data-comments={isComment}
        rows={1}
        autoFocus={autoFocus}
        aria-label="Timeline editor"
        role="combobox"
        aria-multiline="true"
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-controls={showSuggestions ? id : undefined}
        aria-activedescendant={showSuggestions && tools.length ? `${id}-${index}` : undefined}
        aria-invalid={showValidation || undefined}
        aria-describedby={showValidation ? `${id}-validation` : undefined}
        spellCheck={false}
        onChange={(event) => {
          setInvalidCommand(false)
          const field = event.currentTarget
          if (!isComment && field.value.startsWith('#')) {
            field.value = displayValue
            return
          }
          const raw = value.slice(0, commentPrefix) + field.value
          const caret = sanitizeTimelineText(
            raw.slice(0, field.selectionStart + commentPrefix)
          ).length
          const text = sanitizeTimelineText(raw)
          if (!timelineCommentsAllowed(text, commentScoped, !commentAllowed)) {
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
          if (!showValidation && document.activeElement === event.currentTarget)
            updateCommand(event.currentTarget)
        }}
        onBlur={() => {
          setCommand(undefined)
          setInvalidCommand(false)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (isComment && event.key === 'Enter') {
            event.preventDefault()
            const text = value + '\n'
            onChange?.(text, text.length)
            return
          }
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
          const field = event.currentTarget
          if (
            trailing &&
            !isComment &&
            event.key === 'Enter' &&
            !event.shiftKey &&
            field.value.trim()
          ) {
            event.preventDefault()
            const selection = timelineCommandAt(field.value, field.selectionStart)
            const tool =
              selection &&
              (command?.query === selection.query
                ? tools[index]
                : availableTools.find(
                    ([, option]) => option.label.toLowerCase() === selection.query
                  ))
            if (selection && tool) insert(tool[0], selection)
            else {
              setCommand(undefined)
              setInvalidCommand(true)
            }
            return
          }
          if (event.key === 'Escape' && (showSuggestions || showValidation)) {
            event.preventDefault()
            setCommand(undefined)
            setInvalidCommand(false)
            return
          }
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
              setInvalidCommand(false)
              onBoundaryKey(
                event.key as TimelineEditorBoundaryKey,
                isComment && atStart && (event.key === 'ArrowLeft' || event.key === 'Backspace')
                  ? 0
                  : field.selectionStart + commentPrefix
              )
              return
            }
          }
          if (
            showSuggestions &&
            (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
            tools.length
          ) {
            event.preventDefault()
            setActive((index + (event.key === 'ArrowDown' ? 1 : -1) + tools.length) % tools.length)
          }
        }}
      />
      {showSuggestions && (
        <div
          key="suggestions"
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
              <span>{tool.label}</span>
              <small>{tool.description}</small>
            </button>
          ))}
        </div>
      )}
      {showValidation && (
        <div
          key="validation"
          ref={menu}
          popover="manual"
          id={`${id}-validation`}
          role="tooltip"
          className="app-tooltip timeline-command-tooltip"
        >
          The typed text is not a valid command.
        </div>
      )}
    </div>
  )
}
