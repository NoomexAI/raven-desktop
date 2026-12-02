import { useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { innerCanScroll } from './scroll-boundary'
import { historyPageSize } from '../../../shared/pagination'
const loadThreshold = 120

type Range = { firstId: string; count: number }
type ScrollAnchor = {
  conversationId: string
  viewport: HTMLElement
  item?: HTMLElement
  top: number
  atEnd: boolean
  waiting: boolean
}

export function useHistoryWindow(
  conversationId: string | undefined,
  ids: readonly string[],
  content: RefObject<HTMLElement | null>,
  ready: boolean,
  scrollToLatest = false,
  loadEarlier?: () => Promise<boolean>
): { first: number; revealFrom: (id: string) => void } {
  const [ranges, setRanges] = useState<Map<string, Range>>(() => new Map())
  const [reveal, setReveal] = useState<{ conversationId: string; firstId?: string }>()
  const anchor = useRef<ScrollAnchor>(undefined)
  const opened = useRef(false)
  const range = conversationId ? ranges.get(conversationId) : undefined
  const retained = range ? ids.indexOf(range.firstId) : -1
  const first =
    retained < 0 ? Math.max(0, ids.length - (range?.count ?? historyPageSize)) : retained

  function retain(index: number): void {
    if (!conversationId || !ids[index]) return
    const range = { firstId: ids[index], count: ids.length - index }
    setRanges((previous) => new Map(previous).set(conversationId, range))
  }

  // Keep the oldest displayed card in place when a new activity or turn arrives.
  if (reveal) {
    setReveal(undefined)
    const before = reveal.firstId ? ids.indexOf(reveal.firstId) : first
    if (reveal.conversationId === conversationId && before >= 0)
      retain(Math.max(0, before - historyPageSize))
  } else if (ready && ids.length && retained < 0) retain(first)

  function revealFrom(id: string): void {
    const index = ids.indexOf(id)
    if (index >= 0 && index < first) retain(index)
  }

  useLayoutEffect(() => {
    const previous = anchor.current
    if (ready && previous?.conversationId === conversationId && previous?.waiting) return
    anchor.current = undefined
    if (!ready || previous?.conversationId !== conversationId) return
    const viewport = content.current?.parentElement
    if (!viewport) return
    if (previous?.viewport !== viewport) return
    if (previous.item?.getClientRects().length) {
      const offset = previous.item.getBoundingClientRect().top - previous.top
      viewport.scrollTo({ top: viewport.scrollTop + offset, behavior: 'instant' })
    } else if (previous.atEnd) {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'instant' })
    }
  })

  const prepend = useEffectEvent((viewport: HTMLElement, item?: HTMLElement) => {
    if (!conversationId || (first === 0 && !loadEarlier) || anchor.current) return
    const position: ScrollAnchor = {
      conversationId,
      viewport,
      item,
      top: item?.getBoundingClientRect().top ?? 0,
      atEnd: viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 1,
      waiting: !!loadEarlier
    }
    anchor.current = position
    if (!loadEarlier) {
      retain(Math.max(0, first - historyPageSize))
      return
    }
    const firstId = ids[first]
    void loadEarlier().then((loaded) => {
      if (anchor.current !== position) return
      if (!loaded) {
        anchor.current = undefined
        return
      }
      position.waiting = false
      setReveal({ conversationId, firstId })
    })
  })

  const size = ids.length
  const hasRemotePage = !!loadEarlier
  useLayoutEffect(() => {
    const root = content.current
    const viewport = root?.parentElement
    if (!ready || (!first && !hasRemotePage) || !root || !viewport) return

    function entries(): HTMLElement[] {
      return [...root!.querySelectorAll<HTMLElement>('[data-history-entry]')].filter(
        (element) => element.getClientRects().length > 0
      )
    }
    function headerHeight(): number {
      return root!.querySelector<HTMLElement>('.timeline__header')?.offsetHeight ?? 0
    }
    function visibleEntry(): HTMLElement | undefined {
      const visible = viewport!.getBoundingClientRect()
      const top = visible.top + headerHeight()
      return entries().find((entry) => {
        const rect = entry.getBoundingClientRect()
        return rect.bottom > top && rect.top < visible.bottom
      })
    }
    function loadOlder(): void {
      prepend(viewport!, visibleEntry())
    }

    let previousTop = viewport.scrollTop
    function openAtLatest(): void {
      if (!scrollToLatest || opened.current || !viewport!.clientHeight) return
      opened.current = true
      viewport!.scrollTo({ top: viewport!.scrollHeight, behavior: 'instant' })
      previousTop = viewport!.scrollTop
    }
    function onScroll(): void {
      const top = viewport!.scrollTop
      const approachingTop = top < previousTop && top <= loadThreshold
      previousTop = top
      const pending = anchor.current
      if (pending?.waiting && pending.viewport === viewport) {
        const item = visibleEntry()
        pending.item = item
        pending.top = item?.getBoundingClientRect().top ?? 0
        pending.atEnd = viewport!.scrollHeight - top - viewport!.clientHeight <= 1
      } else if (approachingTop) loadOlder()
    }
    function onWheel(event: WheelEvent): void {
      if (
        viewport!.scrollTop === 0 &&
        event.deltaY < 0 &&
        !event.ctrlKey &&
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        !innerCanScroll(event.target, viewport!, event.deltaY)
      )
        loadOlder()
    }
    function onKey(event: KeyboardEvent): void {
      if (
        viewport!.scrollTop === 0 &&
        !event.defaultPrevented &&
        ['PageUp', 'ArrowUp', 'Home'].includes(event.key) &&
        !(
          event.target instanceof Element &&
          event.target.closest('input, textarea, [contenteditable]')
        ) &&
        !innerCanScroll(event.target, viewport!, -1)
      )
        loadOlder()
    }

    let frame = 0
    function checkHeight(): void {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        openAtLatest()
        const available = viewport!.clientHeight - headerHeight()
        if (available <= 0) return
        const mounted = entries()
        const start = mounted[0]?.getBoundingClientRect().top
        const end = mounted.at(-1)?.getBoundingClientRect().bottom
        // The timeline's trailing input and blank space don't count as history.
        if (start === undefined || end === undefined || end - start <= available) loadOlder()
      })
    }

    const resize = new ResizeObserver(checkHeight)
    resize.observe(viewport)
    resize.observe(root)
    for (const entry of root.querySelectorAll('[data-history-entry]')) resize.observe(entry)
    const header = root.querySelector('.timeline__header')
    if (header) resize.observe(header)
    viewport.addEventListener('scroll', onScroll, { passive: true })
    viewport.addEventListener('wheel', onWheel, { passive: true })
    viewport.addEventListener('keydown', onKey)
    openAtLatest()
    checkHeight()
    return () => {
      viewport.removeEventListener('scroll', onScroll)
      viewport.removeEventListener('wheel', onWheel)
      viewport.removeEventListener('keydown', onKey)
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [content, conversationId, first, hasRemotePage, ready, scrollToLatest, size])

  return { first, revealFrom }
}
