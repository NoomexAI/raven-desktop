import { useId, useRef, useState, type PointerEvent } from 'react'

const clamp = (value: number): number => Math.max(0, Math.min(1, value))

function fromHex(hex: string): { hue: number; saturation: number; brightness: number } {
  const rgb = Number.parseInt(hex.slice(1), 16)
  const red = ((rgb >> 16) & 255) / 255
  const green = ((rgb >> 8) & 255) / 255
  const blue = (rgb & 255) / 255
  const brightness = Math.max(red, green, blue)
  const delta = brightness - Math.min(red, green, blue)
  const sector = !delta
    ? 0
    : brightness === red
      ? (green - blue) / delta
      : brightness === green
        ? 2 + (blue - red) / delta
        : 4 + (red - green) / delta
  return {
    hue: (sector * 60 + 360) % 360,
    saturation: brightness ? delta / brightness : 0,
    brightness
  }
}

function toHex(hue: number, saturation: number, brightness: number): string {
  const channels = [5, 3, 1].map((offset) => {
    const position = (offset + hue / 60) % 6
    const channel = brightness * (1 - saturation * Math.max(0, Math.min(position, 4 - position, 1)))
    return Math.round(channel * 255)
      .toString(16)
      .padStart(2, '0')
  })
  return `#${channels.join('')}`
}

export function ThemeColorPicker({
  label,
  value,
  onChange
}: {
  label: string
  value: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [hexDraft, setHexDraft] = useState<string>()
  const [lastHue, setLastHue] = useState(0)
  const { hue: colorHue, saturation, brightness } = fromHex(value)
  const hue = saturation ? colorHue : lastHue

  function pick(event: PointerEvent<HTMLDivElement>): void {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    setLastHue(hue)
    onChange(
      toHex(hue, clamp((event.clientX - left) / width), 1 - clamp((event.clientY - top) / height))
    )
  }

  return (
    <>
      <button
        className="theme-color-picker__trigger"
        type="button"
        ref={trigger}
        aria-label={`${label} color, ${value}`}
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
      >
        <span style={{ background: value }} />
        {value}
      </button>
      <div
        id={id}
        className="theme-color-picker"
        popover="auto"
        role="group"
        aria-label={`${label} color picker`}
        onToggle={(event) => {
          const visible = event.newState === 'open'
          setOpen(visible)
          setHexDraft(undefined)
          const anchor = trigger.current?.getBoundingClientRect()
          if (!visible || !anchor) return
          const popup = event.currentTarget
          const { width, height } = popup.getBoundingClientRect()
          const below = anchor.bottom + 6
          popup.style.left = `${Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8))}px`
          popup.style.top = `${below + height + 8 <= window.innerHeight ? below : Math.max(8, anchor.top - height - 6)}px`
        }}
      >
        <div
          className="theme-color-picker__surface"
          role="group"
          tabIndex={0}
          aria-label="Saturation and brightness. Use arrow keys to adjust."
          style={{ backgroundColor: `hsl(${hue} 100% 50%)` }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return
            event.currentTarget.setPointerCapture(event.pointerId)
            pick(event)
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event)
          }}
          onKeyDown={(event) => {
            const deltas: Record<string, [number, number]> = {
              ArrowLeft: [-0.02, 0],
              ArrowRight: [0.02, 0],
              ArrowUp: [0, 0.02],
              ArrowDown: [0, -0.02]
            }
            const delta = deltas[event.key]
            if (!delta) return
            event.preventDefault()
            setLastHue(hue)
            onChange(toHex(hue, clamp(saturation + delta[0]), clamp(brightness + delta[1])))
          }}
        >
          <span
            className="theme-color-picker__marker"
            style={{
              left: `${saturation * 100}%`,
              top: `${(1 - brightness) * 100}%`
            }}
          />
        </div>
        <label className="theme-color-picker__hue">
          Hue
          <input
            type="range"
            min={0}
            max={359}
            value={Math.min(359, Math.round(hue))}
            onChange={(event) => {
              const nextHue = Number(event.currentTarget.value)
              setLastHue(nextHue)
              onChange(toHex(nextHue, saturation, brightness))
            }}
          />
        </label>
        <label className="theme-color-picker__hex">
          Hex
          <input
            value={hexDraft ?? value}
            maxLength={7}
            spellCheck={false}
            onBlur={() => setHexDraft(undefined)}
            onChange={(event) => {
              const draft = event.currentTarget.value
              setHexDraft(draft)
              if (/^#?[0-9a-f]{6}$/i.test(draft))
                onChange(`#${draft.replace(/^#/, '').toLowerCase()}`)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
          />
        </label>
      </div>
    </>
  )
}
