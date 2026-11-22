import type { Conversation, Knowledge, KnowledgeFile } from '../../shared/backend'
import { readOnlyMessage, type ConversationAccess } from '../../shared/conversation-access'

export function createConversationAccess(deps: {
  conversation: (id: string) => Promise<Conversation>
  knowledges: () => Promise<Knowledge[]>
  files: (name: string) => Promise<KnowledgeFile[]>
}): {
  check: (id: string) => Promise<ConversationAccess>
  ensureWritable: (id: string) => Promise<void>
} {
  async function check(id: string): Promise<ConversationAccess> {
    const conversation = await deps.conversation(id)
    const missing = new Set<string>()
    const selections = conversation.scope.selections
    if (selections.length) {
      const available = new Set((await deps.knowledges()).map((knowledge) => knowledge.name))
      for (const name of new Set(selections.map((selection) => selection.knowledge_name))) {
        if (!available.has(name)) {
          missing.add(name)
          continue
        }
        const selectedFiles = selections.filter(
          (selection) =>
            selection.knowledge_name === name && (selection.file_id || selection.file_name)
        )
        if (!selectedFiles.length) continue
        const files = await deps.files(name)
        for (const selection of selectedFiles) {
          if (
            !files.some(
              (file) =>
                (!selection.file_id || file.file_id === selection.file_id) &&
                (!selection.file_name || file.file_name === selection.file_name)
            )
          )
            missing.add(
              `${name} / ${selection.file_name ?? selection.file_id}${selection.file_name && selection.file_id ? ` (ID: ${selection.file_id})` : ''}`
            )
        }
      }
    }
    return { conversationId: id, readOnly: missing.size > 0, missing: [...missing] }
  }
  return {
    check,
    async ensureWritable(id) {
      const access = await check(id)
      if (access.readOnly) throw new Error(readOnlyMessage(access))
    }
  }
}
