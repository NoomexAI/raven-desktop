export function toolScrollBoundary(parent: HTMLElement, tool: HTMLElement, topInset = 0): number {
  return Math.max(
    0,
    parent.scrollTop +
      tool.getBoundingClientRect().top -
      parent.getBoundingClientRect().top -
      parent.clientTop -
      topInset
  )
}

export function innerCanScroll(
  target: EventTarget | null,
  parent: HTMLElement,
  direction = 1
): boolean {
  let element = target instanceof Element ? target : null
  while (element && element !== parent) {
    if (
      element instanceof HTMLElement &&
      /auto|scroll/.test(getComputedStyle(element).overflowY) &&
      (direction < 0
        ? element.scrollTop > 1
        : element.scrollHeight - element.clientHeight - element.scrollTop > 1)
    )
      return true
    element = element.parentElement
  }
  return false
}
