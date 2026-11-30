import { memo, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './chat-markdown.css'
import {
  SearchHighlightContext,
  SearchHighlightFieldContext,
  SearchHighlightContentContext
} from '../workspace/search-highlight-context'
import { highlightMarkdown } from '../workspace/search-highlights'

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
      </div>
      <pre ref={content}>{children}</pre>
    </div>
  )
}

export const ChatMarkdown = memo(function ChatMarkdown({
  children
}: {
  children: string
}): React.JSX.Element {
  const inheritedTerms = useContext(SearchHighlightContext)
  const field = useContext(SearchHighlightFieldContext)
  const contentField = useContext(SearchHighlightContentContext)
  const terms = field === 'all' || field === contentField ? inheritedTerms : []
  return (
    <div className="chat-markdown" data-select-all-scope>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[highlightMarkdown, { terms }]]}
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
})
