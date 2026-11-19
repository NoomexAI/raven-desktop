import { useEffect, useRef, type ReactNode } from 'react'
import { resultHeaderPinned, scrollResultSection } from '../workspace/result-section-scroll'

export function ScrollableResultSection({ children }: { children: ReactNode }): React.JSX.Element {
  const section = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const wrapper = section.current
    const parent = wrapper?.closest<HTMLElement>('.workspace-tabs__panel')
    const header = wrapper?.querySelector<HTMLElement>('.retrieval-disclosure__header')
    if (!wrapper || !parent || !header) return

    function update(): void {
      const mode = resultHeaderPinned(parent!, header!) ? 'inner' : 'page'
      if (wrapper!.dataset.contentScroll !== mode) wrapper!.dataset.contentScroll = mode
    }
    function wheel(event: WheelEvent): void {
      if (
        !event.cancelable ||
        event.ctrlKey ||
        event.defaultPrevented ||
        !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
      )
        return
      const list =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-result-scroll]')
          : null
      if (!list || !wrapper!.contains(list)) return
      const unit =
        event.deltaMode === 1
          ? parseFloat(getComputedStyle(list).lineHeight) || 16
          : event.deltaMode === 2
            ? parent!.clientHeight
            : 1
      event.preventDefault()
      scrollResultSection(parent!, header!, list, event.deltaY * unit)
      update()
    }
    update()
    parent.addEventListener('scroll', update, { passive: true })
    wrapper.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('resize', update)
    const resize = new ResizeObserver(update)
    resize.observe(parent)
    resize.observe(wrapper)
    return () => {
      parent.removeEventListener('scroll', update)
      wrapper.removeEventListener('wheel', wheel)
      window.removeEventListener('resize', update)
      resize.disconnect()
    }
  }, [])
  return (
    <div className="retrieval-disclosure" ref={section}>
      {children}
    </div>
  )
}
