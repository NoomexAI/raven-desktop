export type ConversationAccess = { conversationId: string; readOnly: boolean; missing: string[] }
export type ConversationAccessState = { access?: ConversationAccess; error?: string }
export const conversationAccessChannels = {
  check: 'conversation:access',
  changed: 'conversation:access-changed'
} as const
export interface ConversationAccessApi {
  getConversationAccess(id: string): Promise<ConversationAccess>
  onConversationAccessChanged(listener: () => void): () => void
}
export function readOnlyMessage(access: ConversationAccess): string {
  return `This conversation is read-only because scoped resources are missing: ${access.missing.join(', ')}.`
}
