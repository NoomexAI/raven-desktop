import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './tooltip.css'

export function Tooltip({
  id,
  text,
  children
}: {
  id: string
  text: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <div data-tooltip={text} data-tooltip-id={id}>
      {children}
    </div>
  )
}

type Target = { element: HTMLElement; text: string; id: string; cursor?: { x: number; y: number } }

export function Tooltips(): React.JSX.Element | null {
  const fallbackId = useId()
  const bubble = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<Target>()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let pending: Target | undefined
    function hide(): void {
      clearTimeout(timer)
      pending = undefined
      setTarget(undefined)
    }
    function find(event: Event): HTMLElement | null {
      if (document.documentElement.dataset.tabDragging) return null
      return event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-tooltip]')
        : null
    }
    function select(event: Event, cursor?: { x: number; y: number }): void {
      const element = find(event)
      if (!element?.dataset.tooltip) {
        hide()
        return
      }
      if (pending?.element === element) return
      hide()
      pending = {
        element,
        text: element.dataset.tooltip,
        id: element.dataset.tooltipId ?? fallbackId,
        cursor
      }
      if (cursor) timer = setTimeout(() => setTarget(pending), 400)
      else setTarget(pending)
    }
    function move(event: MouseEvent): void {
      const cursor = { x: event.clientX, y: event.clientY }
      select(event, cursor)
      if (pending) {
        pending = { ...pending, cursor }
        setTarget((current) => (current?.element === pending?.element ? pending : current))
      }
    }
    function focus(event: FocusEvent): void {
      select(event)
    }
    function leave(event: MouseEvent): void {
      if (
        pending &&
        (!(event.relatedTarget instanceof Node) || !pending.element.contains(event.relatedTarget))
      )
        hide()
    }
    function blur(event: FocusEvent): void {
      if (
        pending &&
        (!(event.relatedTarget instanceof Node) || !pending.element.contains(event.relatedTarget))
      )
        hide()
    }
    function key(event: KeyboardEvent): void {
      if (event.key === 'Escape') hide()
    }
    document.addEventListener('mousemove', move)
    document.addEventListener('mouseout', leave)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('mousemove', move)
      document.removeEventListener('mouseout', leave)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('blur', hide)
    }
  }, [fallbackId])

  const targetElement = target?.element
  const targetId = target?.id
  useEffect(() => {
    if (!targetElement || !targetId) return
    const element = targetElement.matches('input,button,select,textarea,[tabindex]')
      ? targetElement
      : targetElement.querySelector<HTMLElement>('input,button,select,textarea,[tabindex]')
    if (!element) return
    const previous = element.getAttribute('aria-describedby')
    element.setAttribute(
      'aria-describedby',
      [...new Set([...(previous?.split(/\s+/) ?? []), targetId])].join(' ')
    )
    return () => {
      if (previous === null) element.removeAttribute('aria-describedby')
      else element.setAttribute('aria-describedby', previous)
    }
  }, [targetElement, targetId])

  useLayoutEffect(() => {
    if (!target || !bubble.current) return
    if (!target.element.isConnected) {
      bubble.current.style.visibility = 'hidden'
      return
    }
    const rect = target.element.getBoundingClientRect()
    const { width, height } = bubble.current.getBoundingClientRect()
    const x = target.cursor ? target.cursor.x + 18 : rect.left + 16
    const y = target.cursor?.y ?? rect.bottom
    const left = Math.max(8, Math.min(x - 16, window.innerWidth - width - 8))
    const above = y + height + 18 > window.innerHeight - 8
    bubble.current.style.left = `${left}px`
    bubble.current.style.top = `${Math.max(8, above ? y - height - 14 : y + 18)}px`
    bubble.current.style.setProperty(
      '--tooltip-tail-left',
      `${Math.max(12, Math.min(x - left, width - 12))}px`
    )
    bubble.current.dataset.above = String(above)
  }, [target])

  if (!target) return null
  return createPortal(
    <div id={target.id} ref={bubble} role="tooltip" className="app-tooltip">
      {target.text}
    </div>,
    document.body
  )
}
