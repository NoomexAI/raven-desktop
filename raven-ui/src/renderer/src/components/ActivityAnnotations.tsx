import { Chevron } from './Chevron'

export function ActivityCommentHeading({
  text,
  expanded,
  onToggle,
  onEdit,
  hidden = false
}: {
  text: string
  expanded: boolean
  onToggle: () => void
  onEdit?: () => void
  hidden?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="activity-editor__comment-heading"
      hidden={hidden}
      aria-expanded={expanded}
      onClick={onToggle}
      onDoubleClick={onEdit}
      data-tooltip={text}
    >
      <span className="single-line-title">{text}</span>
      <Chevron size={14} expanded={expanded} />
    </button>
  )
}

export function ActivitySpacer({
  lines,
  hidden = false,
  onActivate,
  lastInput = false,
  commentScoped = false,
  commentPreview = false,
  text
}: {
  lines: number
  hidden?: boolean
  onActivate?: () => void
  lastInput?: boolean
  commentScoped?: boolean
  commentPreview?: boolean
  text?: string
}): React.JSX.Element {
  return (
    <div
      className="activity-editor__spacer"
      style={{ height: `${lines * 1.8}em` }}
      hidden={hidden}
      data-editable={Boolean(onActivate)}
      data-last-input={lastInput}
      data-comment-scoped={commentScoped}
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
      {commentPreview && <ActivityCommentGuide />}
      {text}
    </div>
  )
}

export function ActivityCommentGuide(): React.JSX.Element {
  return (
    <svg className="activity-editor__comment-guide" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M.5 0v6a5 5 0 0 0 5 5H18" />
    </svg>
  )
}
