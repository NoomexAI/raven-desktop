import type { ReconstructedFile, RetrievedSection } from '../../../shared/retrieval'

export type ViewerDocument = { key: string; title: string } & (
  | { kind: 'metadata'; item: Record<string, unknown> }
  | { kind: 'retrieved-section'; section: RetrievedSection; agreement?: string }
  | { kind: 'reconstructed-file'; file: ReconstructedFile }
)
