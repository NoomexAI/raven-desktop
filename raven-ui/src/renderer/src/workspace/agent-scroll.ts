import { innerCanScroll } from './scroll-boundary'

export type AgentScrollPosition = { top: number; following: boolean }
export type AgentScrollController = {
  setReady: (ready: boolean) => void
  followLatest: () => void
  dispose: () => void
}

/** Follow output until the user scrolls away; layout changes never change that intent. */
export function createAgentScrollController(
  viewport: HTMLElement,
  content: HTMLElement,
  position: AgentScrollPosition
): AgentScrollController {
  let ready = false
  let restored = false
  let suspended = false
  const measure = (): { top: number; height: number; visible: number } => ({
    top: viewport.scrollTop,
    height: viewport.scrollHeight,
    visible: viewport.clientHeight
  })
  let last = measure()
  function remember(): void {
    last = measure()
    position.top = last.top
  }
  function atBottom(): boolean {
    return viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <= 4
  }
  function layout(): void {
    if (!ready) return
    if (!viewport.clientHeight) {
      suspended = true
      return
    }
    if (!restored || suspended || position.following) {
      viewport.scrollTop = position.following
        ? Math.max(0, viewport.scrollHeight - viewport.clientHeight)
        : Math.min(position.top, Math.max(0, viewport.scrollHeight - viewport.clientHeight))
      restored = true
    }
    suspended = false
    remember()
  }
  function scroll(): void {
    if (!ready || !restored || !viewport.clientHeight) return
    const next = measure()
    // Browser anchoring, shrinking content and composer resizing are not user scroll commands.
    if (next.height === last.height && next.visible === last.visible) {
      if (next.top < last.top - 1) position.following = false
      else if (next.top > last.top + 1 && atBottom()) position.following = true
    }
    remember()
  }
  function wheel(event: WheelEvent): void {
    if (
      !ready ||
      !restored ||
      event.ctrlKey ||
      Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
      innerCanScroll(event.target, viewport, event.deltaY)
    )
      return
    // Stop before the browser scrolls, so an arriving token cannot pull the user back down.
    if (event.deltaY < 0 && viewport.scrollTop > 0) position.following = false
    else if (event.deltaY > 0 && atBottom()) position.following = true
  }
  function pointer(): void {
    if (ready && restored) position.following = false
  }
  function key(event: KeyboardEvent): void {
    if (!ready || !restored) return
    const up =
      ['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)
    if (up && !innerCanScroll(event.target, viewport, -1)) position.following = false
    if (
      event.target instanceof Element &&
      event.target.closest('summary') &&
      (event.key === 'Enter' || event.key === ' ')
    )
      position.following = false
  }
  viewport.addEventListener('scroll', scroll, { passive: true })
  viewport.addEventListener('wheel', wheel, { passive: true })
  viewport.addEventListener('pointerdown', pointer, { passive: true })
  viewport.addEventListener('keydown', key)
  const observer = new ResizeObserver(layout)
  observer.observe(viewport)
  observer.observe(content)
  return {
    setReady(value) {
      ready = value
      layout()
    },
    followLatest() {
      position.following = true
      layout()
    },
    dispose() {
      ready = false
      observer.disconnect()
      viewport.removeEventListener('scroll', scroll)
      viewport.removeEventListener('wheel', wheel)
      viewport.removeEventListener('pointerdown', pointer)
      viewport.removeEventListener('keydown', key)
    }
  }
}
