import type { ReconstructedFile, RetrievedSection } from '../../../shared/retrieval'
import type { AgentSource } from '../../../shared/agent-chain'

export type ViewerDocument = { key: string; title: string } & (
  | { kind: 'metadata'; item: Record<string, unknown> }
  | { kind: 'memory-match'; item: Record<string, unknown> }
  | { kind: 'preference'; item: Record<string, unknown> }
  | { kind: 'retrieved-section'; section: RetrievedSection; agreement?: string }
  | { kind: 'reconstructed-file'; file: ReconstructedFile }
  | { kind: 'agent-chain'; conversationId: string; turnId: string }
  | { kind: 'agent-source'; conversationId: string; turnId: string; source: AgentSource }
)
