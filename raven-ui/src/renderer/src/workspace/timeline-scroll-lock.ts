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

export { innerCanScroll } from './scroll-boundary'
