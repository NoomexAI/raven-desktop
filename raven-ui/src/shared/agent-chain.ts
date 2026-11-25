import type { AgentTool, AgentTurn } from './agent'
import { parseReconstructedFile, type ReconstructedFile } from './retrieval'

export type AgentTurnMessage = {
  message_id: number
  turn_id: string
  message_order: number
  role: string
  content: string | null
  tool_calls?: { call_id: string; name: string; arguments: Record<string, unknown> }[]
  tool_call_id?: string | null
  tool_name?: string | null
}
export type AgentSource = {
  key: string
  knowledge_name: string
  file_name: string
  file_id?: string
  section_ids: string[]
  highlighted_ids: string[]
  read_whole_file: boolean
  snapshot?: ReconstructedFile
}
export type AgentAction = {
  call_id: string
  name: string
  arguments: Record<string, unknown>
  ok?: boolean | null
  result?: unknown
  error?: unknown
  next_action?: string
  sources: string[]
}
export type AgentChain = { turn: AgentTurn; actions: AgentAction[]; sources: AgentSource[] }

export function agentSourceKey(knowledge: string, file: string): string {
  return JSON.stringify([knowledge, file])
}
function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}
function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}
const retrievalTools = new Set([
  'embedded_retrieval',
  'hierarchical_retrieval',
  'vector_conditioned_retrieval',
  'agreement_retrieval'
])
const sectionReads = new Set(['get_sections', 'open_section', 'read_section'])
const fileReads = new Set(['open_file', 'read_file'])

/** Build the chain from canonical messages, never from compacted model memory. */
export function buildAgentChain(turn: AgentTurn, messages: AgentTurnMessage[]): AgentChain {
  const actions: AgentAction[] = []
  const byId = new Map<string, AgentAction>()
  const saved = new Map((turn.result?.tool_calls ?? []).map((tool) => [tool.call_id, tool]))
  const payloads = new Map<string, Record<string, unknown>>()
  function add(callId: string, name: string, args?: Record<string, unknown>): AgentAction {
    const existing = byId.get(callId)
    if (existing) return existing
    const tool = saved.get(callId)
    const action: AgentAction = {
      call_id: callId,
      name,
      arguments: args ?? tool?.arguments ?? {},
      ok: tool?.ok,
      error: tool?.error,
      sources: []
    }
    byId.set(callId, action)
    actions.push(action)
    return action
  }
  for (const message of [...messages].sort((a, b) => a.message_order - b.message_order)) {
    for (const call of message.tool_calls ?? []) add(call.call_id, call.name, call.arguments)
    if (message.role !== 'tool' || !message.tool_call_id) continue
    const action = add(
      message.tool_call_id,
      message.tool_name ?? saved.get(message.tool_call_id)?.name ?? 'Tool'
    )
    let decoded: unknown = message.content
    try {
      decoded = message.content ? JSON.parse(message.content) : null
    } catch {
      /* Plain text tools remain readable. */
    }
    const payload = object(decoded)
    if (payload && typeof payload.ok === 'boolean') {
      payloads.set(action.call_id, payload)
      action.ok = payload.ok
      action.result = payload.result
      action.error = payload.error
      action.next_action = typeof payload.next_action === 'string' ? payload.next_action : undefined
    } else action.result = decoded
  }
  for (const tool of turn.result?.tool_calls ?? []) add(tool.call_id, tool.name, tool.arguments)

  const sources = new Map<string, AgentSource>()
  function source(knowledge?: string, file?: string): AgentSource | undefined {
    if (!knowledge || !file) return undefined
    const key = agentSourceKey(knowledge, file)
    let entry = sources.get(key)
    if (!entry) {
      entry = {
        key,
        knowledge_name: knowledge,
        file_name: file,
        section_ids: [],
        highlighted_ids: [],
        read_whole_file: false
      }
      sources.set(key, entry)
    }
    return entry
  }
  function unique(items: string[], item?: string): void {
    if (item && !items.includes(item)) items.push(item)
  }
  for (const action of actions) {
    const payload = payloads.get(action.call_id)
    const tool: AgentTool | undefined = saved.get(action.call_id)
    const summary = object(payload?.ui_summary) ?? tool?.ui_summary ?? {}
    const retrieves = retrievalTools.has(action.name)
    if (action.ok !== true) continue
    const knowledge = text(action.arguments.knowledge_name) ?? text(summary.knowledge_name)
    const file = text(action.arguments.file_name) ?? text(summary.file_name)
    function hasContent(value: unknown): boolean {
      if (typeof value === 'string') return true
      if (Array.isArray(value)) return value.some(hasContent)
      const item = object(value)
      if (!item) return false
      return (
        typeof item.raw_content === 'string' ||
        typeof item.content === 'string' ||
        (Array.isArray(item.sections) && item.sections.some(hasContent))
      )
    }
    const wholeFileRead = fileReads.has(action.name) && hasContent(action.result)
    const reads =
      retrieves ||
      sectionReads.has(action.name) ||
      wholeFileRead ||
      (action.name === 'list_sections' && action.arguments.get_content === true)
    function visit(value: unknown, inheritedKnowledge = knowledge, inheritedFile = file): void {
      if (Array.isArray(value)) {
        value.forEach((item) => visit(item, inheritedKnowledge, inheritedFile))
        return
      }
      const item = object(value)
      if (!item) return
      const k = text(item.knowledge_name) ?? inheritedKnowledge
      const f = text(item.file_name) ?? inheritedFile
      const entry = source(k, f)
      if (entry) {
        unique(action.sources, entry.key)
        entry.file_id ??= text(item.file_id)
        unique(entry.section_ids, text(item.section_id))
        if (reads) unique(entry.highlighted_ids, text(item.section_id))
        if (wholeFileRead) entry.read_whole_file = true
      }
      for (const [key, child] of Object.entries(item)) {
        if (key !== 'raw_content' && child && typeof child === 'object') visit(child, k, f)
      }
    }
    visit(action.result)
    // Summaries retain navigation references even if a legacy transcript lacks a result.
    if (Array.isArray(summary.file_names))
      for (const name of summary.file_names) {
        const entry = source(knowledge, text(name))
        if (entry) unique(action.sources, entry.key)
      }
    const entry = source(knowledge, file)
    if (entry) {
      unique(action.sources, entry.key)
      if (wholeFileRead) entry.read_whole_file = true
      if (Array.isArray(summary.section_ids))
        for (const id of summary.section_ids) {
          unique(entry.section_ids, text(id))
          if (reads) unique(entry.highlighted_ids, text(id))
        }
    }
    visit(payload?.evidence ?? summary.sections)
  }
  for (const reference of turn.result?.evidence ?? []) {
    const entry = source(reference.knowledge_name, reference.file_name)
    if (entry) {
      unique(entry.section_ids, reference.section_id)
      unique(entry.highlighted_ids, reference.section_id)
    }
  }
  for (const raw of turn.result?.reconstructed_sources ?? []) {
    try {
      const file = parseReconstructedFile(raw as unknown as Record<string, unknown>)
      const entry = source(file.knowledge_name, file.file_name)!
      for (const section of file.sections)
        if (section.highlighted) unique(entry.highlighted_ids, section.section_id)
      entry.snapshot = {
        ...file,
        sections: file.sections.map((section) => ({
          ...section,
          highlighted: entry.read_whole_file || entry.highlighted_ids.includes(section.section_id)
        }))
      }
    } catch {
      /* A bad saved source cannot hide the rest of the turn. */
    }
  }
  return { turn, actions, sources: [...sources.values()] }
}
