import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './chat-markdown.css'

export function ChatMarkdown({ children }: { children: string }): React.JSX.Element {
  return (
    <div className="chat-markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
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
