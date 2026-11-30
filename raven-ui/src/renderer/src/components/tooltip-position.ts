export function positionTooltip(
  bubble: HTMLElement,
  x: number,
  bottom: number,
  top = bottom
): void {
  const { width, height } = bubble.getBoundingClientRect()
  const left = Math.max(8, Math.min(x - 16, window.innerWidth - width - 8))
  const above = bottom + height + 18 > window.innerHeight - 8
  bubble.style.left = `${left}px`
  bubble.style.top = `${Math.max(8, above ? top - height - 14 : bottom + 18)}px`
  bubble.style.setProperty(
    '--tooltip-tail-left',
    `${Math.max(12, Math.min(x - left, width - 12))}px`
  )
  bubble.dataset.above = String(above)
}
