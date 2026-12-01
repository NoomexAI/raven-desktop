import {
  Children,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { LegalDocument } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import './help-page.css'

const guides = {
  'get-started': 'Get Started',
  library: 'Manage Your Library',
  ingestion: 'Ingest Documents',
  investigate: 'Investigate Documents',
  conversations: 'Work in a Conversation',
  agent: 'Inspect Agent Responses',
  packs: 'Move Your Work',
  customize: 'Customize Raven',
  license: 'License',
  'third-party-notices': 'Third-Party Notices'
} as const

type Guide = keyof typeof guides
type HelpLocation = { guide: Guide; anchor?: string }

const topics = Object.keys(guides) as Guide[]
const legalTopics: Guide[] = ['license', 'third-party-notices']
const guideText = import.meta.glob<string>('./guides/*.md', {
  eager: true,
  import: 'default',
  query: '?raw'
})
const screenshot = import.meta.glob<string>('./guides/screenshots/*.png', {
  eager: true,
  import: 'default',
  query: '?url'
})

function headingText(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child) ? headingText(child.props.children) : child
    )
    .join('')
}

function headingId(children: ReactNode): string {
  return headingText(children)
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

function linkLocation(href: string | undefined, guide: Guide): HelpLocation | undefined {
  const match = /^(?:\.\/([\w-]+)\.md)?(?:#([\w-]+))?$/.exec(href ?? '')
  if (!match || (!match[1] && !match[2])) return undefined
  const target = match[1] ?? guide
  return Object.hasOwn(guides, target) ? { guide: target as Guide, anchor: match[2] } : undefined
}

function HelpLegalText({ document }: { document: LegalDocument }): React.JSX.Element {
  const [text, setText] = useState<string>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    void Promise.resolve()
      .then(() => window.api.getLegalText(document))
      .then(
        (value) => {
          if (current) setText(value)
        },
        (failure) => {
          if (current) setError(errorMessage(failure))
        }
      )
    return () => {
      current = false
    }
  }, [document])

  if (error) return <p role="alert">Could not load the legal text. {error}</p>
  if (text === undefined) return <p role="status">Loading…</p>
  return document === 'license' ? (
    <pre>{text}</pre>
  ) : (
    <details>
      <summary>Full third-party notices</summary>
      <pre>{text}</pre>
    </details>
  )
}

export function HelpPage({ sidebarWidth }: { sidebarWidth: number }): React.JSX.Element {
  const [location, navigate] = useState<HelpLocation>({ guide: 'get-started' })
  const reader = useRef<HTMLDivElement>(null)
  const { guide } = location

  useLayoutEffect(() => {
    const content = reader.current
    if (!content) return
    const { anchor } = location
    const target = anchor && document.getElementById(`help-${anchor}`)
    if (target && content.contains(target)) {
      target.scrollIntoView({ block: 'start' })
      target.focus({ preventScroll: true })
    } else {
      content.scrollTop = 0
      content.querySelector('h2')?.focus({ preventScroll: true })
    }
  }, [location])

  const components: Components = {
    h2: ({ children }) => (
      <h3 id={`help-${headingId(children)}`} tabIndex={-1}>
        {children}
      </h3>
    ),
    a: ({ href, children }) => {
      const target = linkLocation(href, guide)
      return target ? (
        <a
          href={href}
          onClick={(event) => {
            event.preventDefault()
            navigate(target)
          }}
        >
          {children}
        </a>
      ) : (
        <span>{children}</span>
      )
    },
    img: ({ src, alt }) => {
      const url = src && screenshot[`./guides/${src.replace(/^\.\//, '')}`]
      return url ? <img src={url} alt={alt} width={1280} height={800} /> : null
    }
  }

  function topicButton(topic: Guide): React.JSX.Element {
    return (
      <button
        key={topic}
        type="button"
        aria-current={guide === topic ? 'page' : undefined}
        onClick={() => navigate({ guide: topic })}
      >
        {guides[topic]}
      </button>
    )
  }

  return (
    <main
      className="workspace help-page"
      style={{ gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }}
      aria-labelledby="help-title"
    >
      <nav className="settings-page__nav help-page__nav" aria-label="Help topics">
        <h1 id="help-title">Help</h1>
        {topics.filter((topic) => !legalTopics.includes(topic)).map(topicButton)}
        <div className="help-page__legal-topics">{legalTopics.map(topicButton)}</div>
      </nav>
      <div className="help-page__content" ref={reader}>
        <article className="help-page__guide" aria-labelledby="help-guide-title" key={guide}>
          <h2 id="help-guide-title" tabIndex={-1}>
            {guides[guide]}
          </h2>
          <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
            {guideText[`./guides/${guide}.md`]}
          </Markdown>
          {(guide === 'license' || guide === 'third-party-notices') && (
            <HelpLegalText document={guide} />
          )}
        </article>
      </div>
    </main>
  )
}
