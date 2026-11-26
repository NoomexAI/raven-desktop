import { useLayoutEffect, useState } from 'react'
import { createTextReveal } from '../workspace/text-reveal'

export function useStreamedText(value: string, streaming: boolean): string {
  // Existing history or a reopened live conversation should appear immediately.
  const [displayed, setDisplayed] = useState(value)
  const [reveal] = useState(() =>
    createTextReveal(value, setDisplayed, {
      request: (callback) => window.requestAnimationFrame(callback),
      cancel: (id) => window.cancelAnimationFrame(id)
    })
  )
  useLayoutEffect(() => {
    reveal.update(value, streaming, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [value, streaming, reveal])
  useLayoutEffect(() => () => reveal.dispose(), [reveal])
  return displayed
}
