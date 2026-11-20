import type { EvidenceReference } from './retrieval'
import { validateEvidence } from './retrieval-input'

export type EvidenceDocument = { sections: EvidenceReference[] }
export type ImportedEvidence = { path: string; document: EvidenceDocument }
export const evidenceChannels = { save: 'evidence:save', open: 'evidence:open' } as const

export function parseEvidenceDocument(value: unknown): EvidenceDocument {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('sections' in value))
    throw new Error('Choose an evidence JSON file containing a sections array.')
  const sections = validateEvidence(value.sections)
  const unique = new Map(sections.map((section) => [JSON.stringify(section), section]))
  return { sections: [...unique.values()] }
}
