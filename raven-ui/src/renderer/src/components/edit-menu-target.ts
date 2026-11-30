type TextField = HTMLInputElement | HTMLTextAreaElement

export type EditTarget =
  | { field: TextField; start: number; end: number; direction: 'forward' | 'backward' | 'none' }
  | { range: Range; scope: Element | null }

export function isEditMenuTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[data-title-menu="Edit"]'))
}

function selectionScope(node: Node): Element | null {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest('[data-select-all-scope]') ?? null
}

export function captureEditTarget(focused: EventTarget | null): EditTarget | undefined {
  if (
    (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) &&
    !focused.matches(':disabled') &&
    focused.selectionStart !== null &&
    focused.selectionEnd !== null
  ) {
    return {
      field: focused,
      start: focused.selectionStart,
      end: focused.selectionEnd,
      direction: focused.selectionDirection ?? 'none'
    }
  }
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed || !selection.toString()) return undefined
  const range = selection.getRangeAt(0).cloneRange()
  const scope = selectionScope(range.startContainer)
  return { range, scope: scope === selectionScope(range.endContainer) ? scope : null }
}

export function restoreEditTarget(target: EditTarget): boolean {
  if ('field' in target) {
    const { field, start, end, direction } = target
    if (!field.isConnected || field.matches(':disabled') || field.closest('[hidden], [inert]'))
      return false
    field.focus({ preventScroll: true })
    if (document.activeElement !== field) return false
    field.setSelectionRange(start, end, direction)
    return true
  }
  const { range } = target
  if (range.collapsed || !range.startContainer.isConnected || !range.endContainer.isConnected)
    return false
  const selection = window.getSelection()
  if (!selection) return false
  selection.removeAllRanges()
  selection.addRange(range)
  return true
}
