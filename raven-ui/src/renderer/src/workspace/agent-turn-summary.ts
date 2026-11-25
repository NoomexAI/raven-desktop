import type { AgentRun, AgentTool, AgentTurn } from '../../../shared/agent'
import { resultExcerpt as excerpt } from './result-summary'

function actionSummary(tool: AgentTool): string {
  const args = tool.arguments ?? {}
  const knowledge = String(
    args.knowledge_name ?? tool.ui_summary?.knowledge_name ?? 'the selected knowledge'
  )
  const file = String(args.file_name ?? tool.ui_summary?.file_name ?? 'the selected file')
  const query = excerpt(String(args.query ?? ''), 70)
  if (tool.name.endsWith('_retrieval'))
    return query ? `Retrieved sections for “${query}”` : 'Retrieved document sections'
  switch (tool.name) {
    case 'list_knowledges':
      return 'Listed knowledges from the library'
    case 'list_files':
      return `Listed files from ${knowledge}`
    case 'list_sections':
      return `Listed sections in ${file}`
    case 'get_sections':
    case 'read_section':
    case 'open_section':
      return `Read sections from ${knowledge}`
    case 'read_file':
    case 'open_file':
      return `Read ${file}`
    case 'search_memory':
      return query ? `Searched memory for “${query}”` : 'Searched conversation memory'
    case 'get_retrieval_scope':
      return 'Inspected the conversation scope'
    case 'list_all_activities':
    case 'list_activities':
      return 'Reviewed recorded activities'
    case 'list_activities_from_turn':
      return 'Reviewed activities from an earlier turn'
    case 'list_preferences':
      return 'Reviewed saved preferences'
    case 'save_preference':
      return `Saved preference${args.text ? ` · “${excerpt(String(args.text), 70)}”` : ''}`
    case 'remove_preference':
      return 'Removed a saved preference'
    default:
      return tool.name.replaceAll('_', ' ')
  }
}

export function agentTurnSummary(
  turn?: AgentTurn,
  run?: AgentRun
): { title: string; description: string } {
  const query = turn?.user_query ?? run?.query ?? ''
  const response = turn?.result?.response ?? run?.response ?? ''
  const tools = turn?.result?.tool_calls ?? run?.tools ?? []
  const actions = [...new Set(tools.filter((tool) => tool.ok !== false).map(actionSummary))]
  const title = actions.length
    ? `${excerpt(actions.slice(0, 2).join(' · '), 150)}${actions.length > 2 ? ` · +${actions.length - 2} more` : ''}`
    : `Responded to “${excerpt(query, 90)}”`
  let preview = excerpt(response, 150)
  try {
    const parsed: unknown = JSON.parse(response)
    if (parsed && typeof parsed === 'object')
      preview = `Returned structured data for “${excerpt(query, 100)}”`
  } catch {
    /* Most replies are prose, not JSON. */
  }
  return {
    title,
    description: `${tools.length ? `${tools.length} action${tools.length === 1 ? '' : 's'} · ` : ''}${preview || 'Response recorded.'}`
  }
}
