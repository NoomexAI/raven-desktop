const alignmentTolerance = 1
const contentRemainders = new WeakMap<HTMLElement, { position: number; fraction: number }>()

export function resultHeaderPinned(parent: HTMLElement, header: HTMLElement): boolean {
  if (!parent.clientHeight || !header.getBoundingClientRect().height) return false
  return (
    Math.abs(
      header.getBoundingClientRect().top - parent.getBoundingClientRect().top - parent.clientTop
    ) <= alignmentTolerance
  )
}

function consume(element: HTMLElement, delta: number): number {
  const previous = element.scrollTop
  element.scrollTo({ top: previous + delta, behavior: 'instant' })
  return element.scrollTop - previous
}

function consumeContent(element: HTMLElement, delta: number): number {
  const previous = element.scrollTop
  const maximum = Math.max(0, element.scrollHeight - element.clientHeight)
  const amount = Math.max(-previous, Math.min(maximum - previous, delta))
  const saved = contentRemainders.get(element)
  const carry = saved?.position === previous ? saved.fraction : 0
  const target = Math.max(0, Math.min(maximum, previous + amount + carry))
  element.scrollTo({ top: target, behavior: 'instant' })
  const position = element.scrollTop
  contentRemainders.set(element, {
    position,
    fraction: position > 0 && position < maximum ? target - position : 0
  })
  // The browser may round scrollTop. Only pass movement beyond a real list edge
  // to the page, rather than leaking pixel-rounding differences into its scroll.
  return amount
}

export function pinResultHeader(parent: HTMLElement, header: HTMLElement): void {
  consume(
    parent,
    header.getBoundingClientRect().top - parent.getBoundingClientRect().top - parent.clientTop
  )
}

export function scrollResultSection(
  parent: HTMLElement,
  header: HTMLElement,
  list: HTMLElement,
  delta: number
): void {
  let remaining = delta
  const offset =
    header.getBoundingClientRect().top - parent.getBoundingClientRect().top - parent.clientTop
  // Move the page up to the sticky boundary before handing the remainder to the list.
  if ((offset > alignmentTolerance && delta > 0) || (offset < -alignmentTolerance && delta < 0)) {
    remaining -= consume(parent, delta > 0 ? Math.min(delta, offset) : Math.max(delta, offset))
  }
  if (resultHeaderPinned(parent, header)) remaining -= consumeContent(list, remaining)
  // At either end of the inner list, continue scrolling the page.
  if (Math.abs(remaining) > 0.01) consume(parent, remaining)
}
