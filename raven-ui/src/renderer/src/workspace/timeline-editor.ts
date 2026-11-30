import { activityTools, type ActivityInput, type ActivityKind } from '../../../shared/activities'

export type TimelineEditorCommandKind = ActivityKind | 'comment'
export const timelineEditorCommands = {
  ...activityTools,
  comment: {
    label: 'Comment',
    description: 'Add a comment to group the following activities.'
  }
} as const

export type TimelineEditorBlock =
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'tool'; input: ActivityInput }
  | { id: string; type: 'anchor'; activityId: string }
  | { id: string; type: 'agent-anchor'; runId?: string; turnId?: string }

export type TimelineCommand = { query: string; start: number; end: number }
export type TimelineEditorCursor = { blockId: string; offset: number; revision: number }
export type TimelineEditorBoundaryKey =
  'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Backspace' | 'Delete'

export function timelineEditorLine(text: string, offset: number): { start: number; end: number } {
  const caret = Math.max(0, Math.min(offset, text.length))
  const start = caret ? text.lastIndexOf('\n', caret - 1) + 1 : 0
  const next = text.indexOf('\n', caret)
  return { start, end: next < 0 ? text.length : next }
}

export function timelineEditorBoundary(
  text: string,
  offset: number,
  key: TimelineEditorBoundaryKey
): { text: string; offset: number } | undefined {
  const caret = Math.max(0, Math.min(offset, text.length))
  const { start, end } = timelineEditorLine(text, caret)
  if (key === 'ArrowUp' && start > 0) {
    const previous = timelineEditorLine(text, start - 1)
    return { text, offset: Math.min(previous.start + caret - start, previous.end) }
  }
  if (key === 'ArrowDown' && end < text.length) {
    const next = timelineEditorLine(text, end + 1)
    return { text, offset: Math.min(next.start + caret - start, next.end) }
  }
  if ((key === 'ArrowLeft' || key === 'Backspace') && caret > 0)
    return key === 'Backspace'
      ? { text: text.slice(0, caret - 1) + text.slice(caret), offset: caret - 1 }
      : { text, offset: caret - 1 }
  if ((key === 'ArrowRight' || key === 'Delete') && caret < text.length)
    return key === 'Delete'
      ? { text: text.slice(0, caret) + text.slice(caret + 1), offset: caret }
      : { text, offset: caret + 1 }
  return undefined
}

/** Keep local notes beside their executed tool when cards join the durable timeline. */
export function timelineTextAnchors(
  blocks: TimelineEditorBlock[],
  executedCards: ReadonlySet<string>
): Map<string, Extract<TimelineEditorBlock, { type: 'text' }>> {
  const anchors = new Map<string, Extract<TimelineEditorBlock, { type: 'text' }>>()
  blocks.forEach((block, index) => {
    const previous = blocks[index - 1]
    const key =
      block.type === 'anchor'
        ? block.activityId
        : block.type === 'agent-anchor'
          ? `agent-${block.turnId ?? block.runId}`
          : block.id
    if (block.type !== 'text' && executedCards.has(key) && previous?.type === 'text')
      anchors.set(key, previous)
  })
  return anchors
}

export function timelineCommandAt(text: string, caret: number): TimelineCommand | undefined {
  const { start, end } = timelineEditorLine(text, caret)
  const query = text.slice(start, end).trim().toLowerCase().replace(/ +/g, ' ')
  return /^[a-z]+(?: [a-z]+)*$/.test(query) ? { query, start, end } : undefined
}

export function timelineCommandMatch(label: string, query: string): number {
  const words = label.toLowerCase().split(' ')
  const prefixes = query.split(' ')
  return words.findIndex((_, start) =>
    prefixes.every((prefix, index) => words[start + index]?.startsWith(prefix))
  )
}

export function insertTimelineTool(
  blocks: TimelineEditorBlock[],
  textId: string,
  command: TimelineCommand,
  input: ActivityInput,
  toolId: string,
  afterId: string
): TimelineEditorBlock[] {
  const last = blocks.at(-1)
  if (last?.type !== 'text' || last.id !== textId) return blocks
  return blocks.flatMap((block): TimelineEditorBlock[] => {
    if (block.id !== textId || block.type !== 'text') return [block]
    const before = block.text.slice(0, command.start)
    const after = block.text.slice(command.end).replace(/^\n/, '')
    return [
      { ...block, text: before },
      { id: toolId, type: 'tool', input },
      { id: afterId, type: 'text', text: after }
    ]
  })
}

export function insertTimelineComment(
  blocks: TimelineEditorBlock[],
  textId: string,
  command: TimelineCommand
): TimelineEditorBlock[] {
  const last = blocks.at(-1)
  if (last?.type !== 'text' || last.id !== textId) return blocks
  return blocks.map((block) =>
    block.id === textId && block.type === 'text'
      ? {
          ...block,
          text: block.text.slice(0, command.start) + '# ' + block.text.slice(command.end)
        }
      : block
  )
}

export function removeTimelineTool(
  blocks: TimelineEditorBlock[],
  id: string
): TimelineEditorBlock[] {
  const index = blocks.findIndex(
    (block) =>
      block.type !== 'text' &&
      (block.id === id || (block.type === 'anchor' && block.activityId === id))
  )
  if (index < 0) return blocks
  const before = blocks[index - 1]
  const after = blocks[index + 1]
  if (before?.type !== 'text' || after?.type !== 'text')
    return blocks.filter((block) => block.id !== id)
  return [
    ...blocks.slice(0, index - 1),
    { ...before, text: [before.text, after.text].filter(Boolean).join('\n') },
    ...blocks.slice(index + 2)
  ]
}

export { sanitizeTimelineText } from '../../../shared/timeline'

/** A new comment needs a blank line after the previous comment's coverage. */
export function timelineCommentsAllowed(
  text: string,
  initiallyScoped: boolean,
  immediatelyAfterBlock = false
): boolean {
  let scoped = initiallyScoped || immediatelyAfterBlock
  const lines = text.split('\n')
  return lines.every((line, index) => {
    if (!line && index < lines.length - 1) scoped = false
    if (!line.startsWith('#')) return true
    if (scoped) return false
    scoped = true
    return true
  })
}

export function timelineCaretRect(input: HTMLTextAreaElement): DOMRect {
  const rect = input.getBoundingClientRect()
  const computed = getComputedStyle(input)
  const mirror = document.createElement('div')
  for (const key of [
    'font',
    'letter-spacing',
    'line-height',
    'padding',
    'border',
    'box-sizing',
    'word-spacing',
    'tab-size'
  ])
    mirror.style.setProperty(key, computed.getPropertyValue(key))
  Object.assign(mirror.style, {
    position: 'fixed',
    visibility: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    width: `${rect.width}px`,
    left: `${rect.left}px`,
    top: `${rect.top - input.scrollTop}px`
  })
  mirror.textContent = input.value.slice(0, input.selectionStart)
  const caret = document.createElement('span')
  caret.textContent = '\u200b'
  mirror.append(caret)
  document.body.append(mirror)
  const position = caret.getBoundingClientRect()
  mirror.remove()
  return position
}
