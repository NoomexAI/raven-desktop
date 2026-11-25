import { useContext } from 'react'
import type { AgentAction, AgentChain, AgentSource } from '../../../../shared/agent-chain'
import { activityTools, type ActivityKind } from '../../../../shared/activities'
import { ViewerContext } from '../../workspace/viewer-context'
import { agentSourceDocument } from '../../workspace/agent-documents'
import { ActivityResultDisclosure } from '../ActivityResultDisclosure'
import { MetadataContent } from '../ResultContent'
import { ChatMarkdown } from '../ChatMarkdown'
import { MemoryResults, PreferenceResults } from './MemoryPreferenceResults'
import { ResultTree } from '../ResultTree'

function ReconstructButton({
  source,
  conversationId,
  turnId,
  connected
}: {
  source: AgentSource
  conversationId: string
  turnId: string
  connected: boolean
}): React.JSX.Element {
  const open = useContext(ViewerContext)
  return (
    <button
      type="button"
      className="agent-chain__reconstruct"
      disabled={!open || (!connected && !source.snapshot)}
      aria-label={`Reconstruct ${source.file_name}`}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        open?.(agentSourceDocument(conversationId, turnId, source))
      }}
    >
      Reconstruct
    </button>
  )
}

export function AgentActionResult({
  action,
  chain,
  conversationId,
  connected
}: {
  action: AgentAction
  chain: AgentChain
  conversationId: string
  connected: boolean
}): React.JSX.Element {
  const files = chain.sources.filter((source) => action.sources.includes(source.key))
  const covered = new Set<string>()
  function findSource(item: Record<string, unknown>): AgentSource | undefined {
    const candidates = files.filter(
      (source) =>
        source.file_name === (item.file_name ?? action.arguments.file_name) &&
        (!item.knowledge_name || item.knowledge_name === source.knowledge_name)
    )
    return candidates.length === 1 ? candidates[0] : undefined
  }
  function value(result: unknown, key: string, depth = 0): React.ReactNode {
    if (Array.isArray(result))
      return result.length ? (
        <ResultTree>
          {result.map((item, index) => (
            <div key={`${key}-${index}`}>{value(item, `${key}-${index}`, depth + 1)}</div>
          ))}
        </ResultTree>
      ) : (
        <p className="activity-muted">No results.</p>
      )
    if (!result || typeof result !== 'object')
      return (
        <ChatMarkdown>{result == null ? 'No result was recorded.' : String(result)}</ChatMarkdown>
      )
    const item = result as Record<string, unknown>
    if ('retrieved_content' in item && depth < 8)
      return value(item.retrieved_content, `${key}-retrieved`, depth + 1)
    const nested = Object.entries(item).filter(
      ([, child]) => Array.isArray(child) || (child && typeof child === 'object')
    )
    if (
      !item.section_id &&
      !item.file_name &&
      !item.safe_name &&
      !item.name &&
      nested.length &&
      nested.length === Object.keys(item).length &&
      depth < 8
    )
      return (
        <ResultTree>
          {Object.entries(item).map(([name, child]) => (
            <ActivityResultDisclosure
              key={name}
              title={name.replaceAll('_', ' ')}
              kind="references"
            >
              {value(child, `${key}-${name}`, depth + 1)}
            </ActivityResultDisclosure>
          ))}
        </ResultTree>
      )
    const source = findSource(item)
    if (source) covered.add(source.key)
    const section = item.section_id !== undefined
    const activity = typeof item.activity_id === 'string'
    const activityName = String(item.kind ?? 'Activity').replaceAll('_', ' ')
    const title = activity
      ? `Activity #${item.sequence ?? item.activity_id} · ${activityName.charAt(0).toUpperCase()}${activityName.slice(1)}`
      : section
        ? `${item.file_name ? `${item.file_name} · ` : ''}Section ${item.section_index ?? item.section_id}`
        : String(item.file_name ?? item.safe_name ?? item.name ?? 'Result')
    return (
      <ActivityResultDisclosure
        kind={
          activity
            ? typeof item.kind === 'string' && Object.hasOwn(activityTools, item.kind)
              ? (item.kind as ActivityKind)
              : 'references'
            : section
              ? 'list_sections'
              : item.file_name
                ? 'list_files'
                : 'list_knowledges'
        }
        title={title}
        actions={
          source && (
            <ReconstructButton
              source={source}
              conversationId={conversationId}
              turnId={chain.turn.turn_id}
              connected={connected}
            />
          )
        }
        viewer={{
          kind: 'metadata',
          key: JSON.stringify([
            'agent-result',
            conversationId,
            chain.turn.turn_id,
            action.call_id,
            key
          ]),
          title,
          item
        }}
      >
        <MetadataContent
          title={title}
          item={
            Array.isArray(item.sections)
              ? Object.fromEntries(Object.entries(item).filter(([name]) => name !== 'sections'))
              : item
          }
        />
        {Array.isArray(item.sections) && value(item.sections, `${key}-sections`, depth + 1)}
      </ActivityResultDisclosure>
    )
  }
  const sourceKey = JSON.stringify([conversationId, chain.turn.turn_id, action.call_id])
  const result =
    action.name === 'search_memory' && Array.isArray(action.result) ? (
      <MemoryResults results={action.result} sourceKey={sourceKey} />
    ) : ['list_preferences', 'save_preference', 'remove_preference'].includes(action.name) &&
      action.result != null ? (
      <PreferenceResults result={action.result} sourceKey={sourceKey} />
    ) : (
      value(action.result, action.call_id)
    )
  return (
    <div className="agent-chain__result">
      {files
        .filter((source) => !covered.has(source.key))
        .map((source) => (
          <div className="agent-chain__source" key={source.key}>
            <span>
              {source.knowledge_name} / {source.file_name}
            </span>
            <ReconstructButton
              source={source}
              conversationId={conversationId}
              turnId={chain.turn.turn_id}
              connected={connected}
            />
          </div>
        ))}
      {result}
      {action.error !== undefined && action.error !== null && (
        <div className="agent-chain__error" role="alert">
          {typeof action.error === 'object' ? (
            <MetadataContent item={action.error as Record<string, unknown>} />
          ) : (
            String(action.error)
          )}
        </div>
      )}
      {action.next_action && <p className="activity-muted">Tool guidance: {action.next_action}</p>}
    </div>
  )
}
