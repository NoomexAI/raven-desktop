import { useEffect, useRef, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './chat-markdown.css'

function ChatCodeBlock({ children }: { children?: ReactNode }): React.JSX.Element {
  const content = useRef<HTMLPreElement>(null)
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => () => clearTimeout(reset.current), [])

  async function copy(): Promise<void> {
    clearTimeout(reset.current)
    try {
      await navigator.clipboard.writeText(content.current?.textContent ?? '')
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    reset.current = setTimeout(() => setStatus('idle'), 2000)
  }
  const label =
    status === 'copied'
      ? 'Copied'
      : status === 'failed'
        ? 'Could not copy. Try again.'
        : 'Copy code block'
  return (
    <div className="chat-code-block">
      <div className="chat-code-block__toolbar">
        <span role="status" className="chat-code-block__status">
          {status === 'failed' ? 'Could not copy' : status === 'copied' ? 'Copied' : ''}
        </span>
        <button
          type="button"
          className="chat-code-block__copy"
          aria-label={label}
          data-tooltip={label}
          onClick={() => void copy()}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={status === 'copied' ? 'm4 10 4 4 8-8' : 'M7 7h9v10H7zM4 13H3V3h9v1'} />
          </svg>
        </button>
      </div>
      <pre ref={content}>{children}</pre>
    </div>
  )
}

export function ChatMarkdown({ children }: { children: string }): React.JSX.Element {
  return (
    <div className="chat-markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          pre: ChatCodeBlock,
          a: ({ href, children }) => {
            if (href?.startsWith('#'))
              return (
                <a
                  href={href}
                  onClick={(event) => {
                    event.preventDefault()
                    const targets = event.currentTarget
                      .closest('.chat-markdown')
                      ?.querySelectorAll<HTMLElement>('[id]')
                    Array.from(targets ?? [])
                      .find((target) => target.id === href.slice(1))
                      ?.scrollIntoView({ block: 'nearest' })
                  }}
                >
                  {children}
                </a>
              )
            if (!href || !/^https?:\/\//i.test(href)) return <span>{children}</span>
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            )
          },
          table: ({ children }) => (
            <div className="chat-markdown__table">
              <table>{children}</table>
            </div>
          )
        }}
      >
        {children}
      </Markdown>
    </div>
  )
}
