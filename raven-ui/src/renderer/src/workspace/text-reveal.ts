const frameIntervalMs = 32
const catchUpTimeMs = 85

type FrameScheduler = {
  request: (callback: (time: number) => void) => number
  cancel: (id: number) => void
}

/** Pace received text only; the canonical response stays untouched. */
export function createTextReveal(
  initial: string,
  publish: (text: string) => void,
  scheduler: FrameScheduler
): {
  update: (text: string, streaming: boolean, immediate?: boolean) => void
  dispose: () => void
} {
  let displayed = initial
  let target = initial
  let animated = false
  let frame: number | undefined
  let lastTime: number | undefined
  let elapsed = 0
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  let segments = segmenter.segment(initial)

  function stop(): void {
    if (frame !== undefined) scheduler.cancel(frame)
    frame = undefined
    lastTime = undefined
    elapsed = 0
  }
  function show(text: string): void {
    if (text === displayed) return
    displayed = text
    publish(text)
  }
  function tick(now: number): void {
    frame = undefined
    elapsed += lastTime === undefined ? frameIntervalMs : Math.max(0, Math.min(64, now - lastTime))
    lastTime = now
    if (elapsed >= frameIntervalMs) {
      const remaining = target.length - displayed.length
      const step = Math.max(1, Math.ceil(remaining * (1 - Math.exp(-elapsed / catchUpTimeMs))))
      let end = Math.min(target.length, displayed.length + step)
      const segment = segments.containing(end)
      if (segment && segment.index < end) end = segment.index + segment.segment.length
      show(target.slice(0, end))
      elapsed = 0
    }
    if (displayed !== target) frame = scheduler.request(tick)
    else stop()
  }
  return {
    update(text, streaming, immediate = false) {
      animated ||= streaming
      const appended = text.startsWith(target)
      target = text
      segments = segmenter.segment(text)
      // Corrections and history loads replace the text directly, rather than mixing responses.
      if (immediate || !animated || !appended) {
        stop()
        show(text)
      } else if (displayed !== target && frame === undefined) {
        frame = scheduler.request(tick)
      } else if (displayed === target) stop()
    },
    dispose: stop
  }
}
