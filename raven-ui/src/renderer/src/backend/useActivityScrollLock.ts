import { useLayoutEffect, type RefObject } from 'react'
import { innerCanScroll, toolScrollBoundary } from '../workspace/activity-scroll-lock'

export function useActivityScrollLock(
  root: RefObject<HTMLDivElement | null>,
  lockedId: string | undefined,
  release: () => void
): void {
  useLayoutEffect(() => {
    const notebook = root.current
    const parent = notebook?.closest<HTMLElement>('.workspace-tabs__panel')
    if (!notebook || !parent || !lockedId) return
    const tool = (): HTMLElement | undefined =>
      [...notebook.querySelectorAll<HTMLElement>('[data-activity-tool]')].find(
        (element) => element.dataset.activityTool === lockedId
      )
    const overflow = parent.style.getPropertyValue('overflow-y')
    const overscroll = parent.style.getPropertyValue('overscroll-behavior-y')
    parent.style.setProperty('overflow-y', 'hidden')
    parent.style.setProperty('overscroll-behavior-y', 'none')
    let boundary = parent.scrollTop
    function update(): void {
      const selected = tool()
      if (!selected) {
        release()
        return
      }
      if (!parent!.clientHeight) return
      const height = selected.querySelector<HTMLElement>('.activity-card')?.offsetHeight ?? 0
      const headerHeight =
        notebook!.querySelector<HTMLElement>('.activity-notebook__header')?.offsetHeight ?? 0
      const available = `${Math.max(120, parent!.clientHeight - headerHeight - height - 120)}px`
      if (selected.style.getPropertyValue('--activity-locked-result-height') !== available)
        selected.style.setProperty('--activity-locked-result-height', available)
      const next = toolScrollBoundary(parent!, selected, headerHeight ? headerHeight + 12 : 0)
      boundary = next
      if (parent!.scrollTop !== boundary) parent!.scrollTop = boundary
    }
    function scroll(): void {
      if (parent!.scrollTop !== boundary) parent!.scrollTop = boundary
    }
    function wheel(event: WheelEvent): void {
      if (
        !event.cancelable ||
        event.ctrlKey ||
        event.deltaY === 0 ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        innerCanScroll(event.target, parent!, event.deltaY)
      )
        return
      event.preventDefault()
    }
    update()
    parent.addEventListener('scroll', scroll, { passive: true })
    parent.addEventListener('wheel', wheel, { passive: false })
    const resize = new ResizeObserver(update)
    resize.observe(parent)
    resize.observe(notebook)
    const header = notebook.querySelector<HTMLElement>('.activity-notebook__header')
    if (header) resize.observe(header)
    const mutation = new MutationObserver(update)
    mutation.observe(notebook, { childList: true, subtree: true })
    return () => {
      parent.removeEventListener('scroll', scroll)
      parent.removeEventListener('wheel', wheel)
      resize.disconnect()
      mutation.disconnect()
      if (overflow) parent.style.setProperty('overflow-y', overflow)
      else parent.style.removeProperty('overflow-y')
      if (overscroll) parent.style.setProperty('overscroll-behavior-y', overscroll)
      else parent.style.removeProperty('overscroll-behavior-y')
    }
  }, [root, lockedId, release])
}
