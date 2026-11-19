import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { WorkspaceTab } from './tabs'
import { tabDropTarget, tabScrollVelocity, type TabDropTarget } from './tab-drop'

type DragSession = {
  id: string
  title: string
  pointerId: number
  handle: HTMLButtonElement
  startX: number
  startY: number
  x: number
  y: number
  offsetX: number
  offsetY: number
  width: number
  height: number
  active: boolean
}
export type TabDragPreview = {
  id: string
  title: string
  left: number
  top: number
  width: number
  height: number
  target?: TabDropTarget
}
type TabDrag = {
  preview?: TabDragPreview
  start: (event: PointerEvent<HTMLButtonElement>, tab: WorkspaceTab) => void
  move: (event: PointerEvent<HTMLButtonElement>) => void
  end: (event: PointerEvent<HTMLButtonElement>) => void
  cancel: () => void
  consumeClick: () => boolean
}

export function useTabDrag(
  bar: RefObject<HTMLDivElement | null>,
  onReorder: (id: string, targetId: string, side: 'before' | 'after') => void
): TabDrag {
  const session = useRef<DragSession | undefined>(undefined)
  const frame = useRef<number | undefined>(undefined)
  const suppressClick = useRef(false)
  const [preview, setPreview] = useState<TabDragPreview>()

  const stop = useCallback((): void => {
    const drag = session.current
    session.current = undefined
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = undefined
    delete document.documentElement.dataset.tabDragging
    if (drag?.handle.hasPointerCapture(drag.pointerId))
      drag.handle.releasePointerCapture(drag.pointerId)
  }, [])
  function cancel(): void {
    if (session.current?.active) suppressClick.current = true
    stop()
    setPreview(undefined)
  }

  useEffect(() => {
    function dismiss(): void {
      if (session.current?.active) suppressClick.current = true
      stop()
      setPreview(undefined)
    }
    function key(event: KeyboardEvent): void {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('blur', dismiss)
    return () => {
      stop()
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', dismiss)
    }
  }, [stop])

  function target(drag: DragSession): TabDropTarget | undefined {
    const element = bar.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    if (
      drag.x < rect.left - 8 ||
      drag.x > rect.right + 8 ||
      drag.y < rect.top - 12 ||
      drag.y > rect.bottom + 12
    )
      return
    return tabDropTarget(
      Array.from(element.querySelectorAll<HTMLElement>('[data-tab-id]')).map((tab) => {
        const bounds = tab.getBoundingClientRect()
        return { id: tab.dataset.tabId!, left: bounds.left, right: bounds.right }
      }),
      drag.id,
      drag.x
    )
  }
  function updatePreview(drag: DragSession): void {
    const drop = target(drag)
    const next = {
      id: drag.id,
      title: drag.title,
      left: drag.x - drag.offsetX,
      top: drag.y - drag.offsetY,
      width: drag.width,
      height: drag.height,
      target: drop
    }
    setPreview((previous) =>
      previous?.left === next.left &&
      previous.top === next.top &&
      previous.target?.id === drop?.id &&
      previous.target?.side === drop?.side
        ? previous
        : next
    )
  }
  function autoScroll(): void {
    let previousTime: number | undefined
    function tick(time: number): void {
      const drag = session.current
      const element = bar.current
      if (!drag?.active || !element) return
      const rect = element.getBoundingClientRect()
      if (drag.y >= rect.top - 12 && drag.y <= rect.bottom + 12) {
        const elapsed = Math.min(32, previousTime === undefined ? 16 : time - previousTime)
        element.scrollLeft += (tabScrollVelocity(drag.x, rect.left, rect.right) * elapsed) / 1000
      }
      previousTime = time
      updatePreview(drag)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }
  function start(event: PointerEvent<HTMLButtonElement>, tab: WorkspaceTab): void {
    if (event.button !== 0 || !event.isPrimary) return
    suppressClick.current = false
    const row = event.currentTarget.closest<HTMLElement>('[data-tab-id]')
    if (!row) return
    const rect = row.getBoundingClientRect()
    session.current = {
      id: tab.id,
      title: tab.title,
      handle: event.currentTarget,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      active: false
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<HTMLButtonElement>): void {
    const drag = session.current
    if (!drag || event.pointerId !== drag.pointerId) return
    drag.x = event.clientX
    drag.y = event.clientY
    if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 6) {
      drag.active = true
      document.documentElement.dataset.tabDragging = 'true'
      autoScroll()
    }
    if (drag.active) {
      event.preventDefault()
      updatePreview(drag)
    }
  }
  function end(event: PointerEvent<HTMLButtonElement>): void {
    const drag = session.current
    if (!drag || event.pointerId !== drag.pointerId) return
    drag.x = event.clientX
    drag.y = event.clientY
    const drop = drag.active ? target(drag) : undefined
    if (drag.active) {
      suppressClick.current = true
      setTimeout(() => {
        suppressClick.current = false
      }, 0)
    }
    cancel()
    if (drop) onReorder(drag.id, drop.id, drop.side)
  }

  return {
    preview,
    start,
    move,
    end,
    cancel,
    consumeClick: () => {
      const suppressed = suppressClick.current
      suppressClick.current = false
      return suppressed
    }
  }
}
