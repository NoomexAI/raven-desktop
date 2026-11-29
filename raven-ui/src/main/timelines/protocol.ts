import type { TimelineLayout, TimelineSnapshot } from '../../shared/timeline'

export type TimelineOperation =
  | { kind: 'get'; profile: string; conversationId: string }
  | { kind: 'save'; profile: string; conversationId: string; layout: TimelineLayout }
  | { kind: 'replace'; profile: string; snapshots: TimelineSnapshot[] }
  | { kind: 'flush' }
  | { kind: 'close' }

export type TimelineRequest = TimelineOperation & { id: number }
export type TimelineReply = { id: number; layout?: TimelineLayout | null; error?: string }
