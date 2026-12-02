export const guides = {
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

export type Guide = keyof typeof guides
export type HelpLocation = { guide: Guide; anchor?: string }

export const topics = Object.keys(guides) as Guide[]
export const legalTopics: Guide[] = ['license', 'third-party-notices']
