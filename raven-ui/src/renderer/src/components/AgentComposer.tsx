import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function AgentComposer({
  value,
  onChange,
  onSend,
  onStop,
  running,
  stopping,
  disabled,
  children,
  modelName,
  readOnly = false
}: {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  onStop: () => void
  running: boolean
  stopping: boolean
  disabled: boolean
  children?: ReactNode
  modelName?: string
  readOnly?: boolean
}): React.JSX.Element {
  const input = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const node = input.current
    if (!node) return
    const resize = (): void => {
      node.style.height = '0px'
      const height = Math.min(180, Math.max(48, node.scrollHeight))
      node.style.height = `${height}px`
      node.style.overflowY = node.scrollHeight > height ? 'auto' : 'hidden'
    }
    resize()
    let width = node.clientWidth
    const observer = new ResizeObserver(() => {
      if (width === node.clientWidth) return
      width = node.clientWidth
      resize()
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [value])
  return (
    <form
      className="agent-panel__composer"
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled && !running) onSend()
      }}
    >
      {children}
      <div className="agent-composer__surface">
        <textarea
          readOnly={readOnly}
          ref={input}
          rows={1}
          aria-label="Message the agent"
          placeholder="Ask about your documents…"
          maxLength={32768}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (!disabled && !running) onSend()
            }
          }}
        />
        <div className="agent-composer__toolbar">
          <span
            className="agent-composer__context"
            data-tooltip={modelName ? `LLM: ${modelName}` : undefined}
          >
            {modelName || 'No LLM configured'}
          </span>
          <button
            className="agent-composer__send"
            type={running ? 'button' : 'submit'}
            aria-label={running ? 'Stop response' : 'Send message'}
            data-tooltip={running ? 'Stop response' : 'Send message'}
            disabled={running ? stopping : disabled}
            onClick={running ? onStop : undefined}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              {running ? (
                <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" />
              ) : (
                <path
                  d="M10 15V5m-5 5 5-5 5 5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </button>
        </div>
      </div>
      <p className="agent-composer__shortcut">
        Enter to send <span>·</span> Shift+Enter for a new line
      </p>
    </form>
  )
}
