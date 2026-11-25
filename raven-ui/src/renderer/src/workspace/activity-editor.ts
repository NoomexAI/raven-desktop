import type { ActivityInput } from '../../../shared/activities'

export type ActivityEditorBlock =
  { id: string; type: 'text'; text: string } | { id: string; type: 'tool'; input: ActivityInput }

export type ActivityCommand = { query: string; start: number; end: number }

/** Keep local notes beside their executed tool when cards join the durable timeline. */
export function activityTextAnchors(
  blocks: ActivityEditorBlock[],
  executedCards: ReadonlySet<string>
): Map<string, Extract<ActivityEditorBlock, { type: 'text' }>> {
  const anchors = new Map<string, Extract<ActivityEditorBlock, { type: 'text' }>>()
  blocks.forEach((block, index) => {
    const previous = blocks[index - 1]
    if (block.type === 'tool' && executedCards.has(block.id) && previous?.type === 'text')
      anchors.set(block.id, previous)
  })
  return anchors
}

export function activityCommandAt(text: string, caret: number): ActivityCommand | undefined {
  const start = caret > 0 ? text.lastIndexOf('\n', caret - 1) + 1 : 0
  const next = text.indexOf('\n', caret)
  const end = next < 0 ? text.length : next
  const match = /^\s*\/([a-z_]*)\s*$/i.exec(text.slice(start, end))
  return match ? { query: match[1], start, end } : undefined
}

export function insertActivityTool(
  blocks: ActivityEditorBlock[],
  textId: string,
  command: ActivityCommand,
  input: ActivityInput,
  toolId: string,
  afterId: string
): ActivityEditorBlock[] {
  const last = blocks.at(-1)
  if (last?.type !== 'text' || last.id !== textId) return blocks
  return blocks.flatMap((block): ActivityEditorBlock[] => {
    if (block.id !== textId || block.type !== 'text') return [block]
    const before = block.text.slice(0, command.start).replace(/\n$/, '')
    const after = block.text.slice(command.end).replace(/^\n/, '')
    return [
      { ...block, text: before },
      { id: toolId, type: 'tool', input },
      { id: afterId, type: 'text', text: after }
    ]
  })
}

export function removeActivityTool(
  blocks: ActivityEditorBlock[],
  id: string
): ActivityEditorBlock[] {
  const index = blocks.findIndex((block) => block.id === id && block.type === 'tool')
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

export function activityCaretRect(input: HTMLTextAreaElement): DOMRect {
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
