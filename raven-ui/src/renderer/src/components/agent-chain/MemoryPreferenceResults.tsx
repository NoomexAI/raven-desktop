import { ActivityResultDisclosure } from '../ActivityResultDisclosure'
import { ResultTree } from '../ResultTree'
import { MetadataContent } from '../ResultContent'
import { ChatMarkdown } from '../ChatMarkdown'
import './agent-chain.css'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : { value }
}
function preview(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim()
  return `${compact.slice(0, 80)}${compact.length > 80 ? '…' : ''}`
}
function messageText(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2)
}
function jsonMessage(content: string): string {
  try {
    const value: unknown = JSON.parse(content)
    if (value && typeof value === 'object')
      return `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``
  } catch {
    /* Ordinary message text is already Markdown. */
  }
  return content
}
type ResultContext = { sourceKey: string }

export function MemoryMatchContent({ item }: { item: Record<string, unknown> }): React.JSX.Element {
  const messages = Array.isArray(item.messages) ? item.messages.map(record) : []
  return (
    <>
      <MetadataContent
        item={Object.fromEntries(
          Object.entries(item).filter(([key]) => key !== 'messages' && key !== 'activity_action')
        )}
      />
      <div className="agent-memory-messages">
        {messages.map((message, index) => {
          const role = String(message.role ?? 'Message')
          const label =
            (
              {
                user: 'Prompt',
                assistant: 'Response',
                tool: 'Tool result',
                system: 'System'
              } as Record<string, string>
            )[role] ?? role
          const content = messageText(message.content)
          return (
            <section className="agent-memory-message" key={index}>
              <h4>{label}</h4>
              {content ? (
                <ChatMarkdown>{jsonMessage(content)}</ChatMarkdown>
              ) : (
                <p className="activity-muted">No message text.</p>
              )}
            </section>
          )
        })}
      </div>
      {typeof item.activity_action === 'string' && (
        <p className="agent-memory-guidance activity-muted">{item.activity_action}</p>
      )}
    </>
  )
}

export function PreferenceContent({ item }: { item: Record<string, unknown> }): React.JSX.Element {
  const text = typeof item.text === 'string' ? item.text : ''
  return (
    <>
      {text && (
        <div className="agent-preference-text">
          <ChatMarkdown>{text}</ChatMarkdown>
        </div>
      )}
      <MetadataContent
        item={Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'text' || !text))}
      />
    </>
  )
}

export function MemoryResults({
  results,
  sourceKey
}: ResultContext & { results: unknown[] }): React.JSX.Element {
  if (!results.length) return <p className="activity-muted">No matching conversation turns.</p>
  return (
    <div className="agent-memory-results">
      <ResultTree>
        {results.map((value, index) => {
          const item = record(value)
          const messages = Array.isArray(item.messages) ? item.messages.map(record) : []
          const prompt = messageText(messages.find((message) => message.role === 'user')?.content)
          let query = prompt
          try {
            const payload = record(JSON.parse(prompt))
            if (typeof payload.current_query === 'string') query = payload.current_query
          } catch {
            /* A plain prompt needs no decoding. */
          }
          const title = `Memory match ${index + 1}${query ? ` · ${preview(query)}` : ''}`
          return (
            <ActivityResultDisclosure
              key={String(item.turn_id ?? index)}
              kind="memory"
              title={title}
              viewer={{
                kind: 'memory-match',
                key: JSON.stringify([sourceKey, 'memory', item.turn_id ?? index]),
                title,
                item
              }}
            >
              <MemoryMatchContent item={item} />
            </ActivityResultDisclosure>
          )
        })}
      </ResultTree>
    </div>
  )
}

export function PreferenceResults({
  result,
  sourceKey
}: ResultContext & { result: unknown }): React.JSX.Element {
  const preferences = Array.isArray(result) ? result : [result]
  if (!preferences.length)
    return <p className="activity-muted">No saved conversation preferences.</p>
  return (
    <div className="agent-preference-results">
      <ResultTree>
        {preferences.map((value, index) => {
          const item = record(value)
          const text = typeof item.text === 'string' ? item.text : ''
          const title = text ? `Preference · ${preview(text)}` : `Preference ${index + 1}`
          return (
            <ActivityResultDisclosure
              key={String(item.preference_id ?? index)}
              kind="preference"
              title={title}
              viewer={{
                kind: 'preference',
                key: JSON.stringify([sourceKey, 'preference', item.preference_id ?? index]),
                title,
                item
              }}
            >
              <PreferenceContent item={item} />
            </ActivityResultDisclosure>
          )
        })}
      </ResultTree>
    </div>
  )
}
