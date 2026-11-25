import { useEffect, useRef, useState } from 'react'

export function AgentResponseActions({
  response,
  onOpenChain
}: {
  response: string
  onOpenChain?: () => void
}): React.JSX.Element {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(reset.current), [])

  async function copy(): Promise<void> {
    clearTimeout(reset.current)
    try {
      await navigator.clipboard.writeText(response)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    reset.current = setTimeout(() => setStatus('idle'), 2000)
  }
  const copyLabel =
    status === 'copied'
      ? 'Response copied'
      : status === 'failed'
        ? 'Could not copy response. Try again.'
        : 'Copy response'

  return (
    <div className="agent-response-actions" role="group" aria-label="Response actions">
      <button
        type="button"
        aria-label={copyLabel}
        data-tooltip={copyLabel}
        disabled={!response}
        onClick={() => void copy()}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {status === 'copied' ? (
            <path d="m4 10 4 4 8-8" />
          ) : (
            <>
              <rect x="7" y="7" width="9" height="10" rx="2.5" />
              <path d="M4 13a1 1 0 0 1-1-1V5.5A2.5 2.5 0 0 1 5.5 3h4A2.5 2.5 0 0 1 12 5.5" />
            </>
          )}
        </svg>
      </button>
      {onOpenChain && (
        <button
          type="button"
          aria-label="Chain of action"
          data-tooltip="Chain of action"
          onClick={onOpenChain}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 2h5v5H3z M12 13h5v5h-5z M5.5 7v5a3.5 3.5 0 0 0 3.5 3.5h3 M11 4.5h4 M13 2.5l2 2-2 2" />
          </svg>
        </button>
      )}
    </div>
  )
}
