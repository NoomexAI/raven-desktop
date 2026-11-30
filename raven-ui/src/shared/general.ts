export type GeneralPreferences = {
  startupPage: 'Conversations' | 'Tools' | 'Library'
  restoreTabs: boolean
  confirmDeletion: boolean
}
export const defaultGeneralPreferences: GeneralPreferences = {
  startupPage: 'Conversations',
  restoreTabs: true,
  confirmDeletion: true
}
export type SavedTab = {
  state?: ToolTabState
  id: string
  kind: 'navigation' | 'retrieval' | 'find' | 'reconstruction' | 'timeline' | 'pack'
  conversationId?: string
}
export type SavedWorkspace = { tabs: SavedTab[]; activeId?: string }
export type StorageLocation = 'home' | 'appearance' | 'logs'
export type GeneralSnapshot = {
  preferences: GeneralPreferences
  paths: Record<StorageLocation, string>
  workspace: SavedWorkspace
}
export const generalChannels = {
  get: 'general:get',
  update: 'general:update',
  changed: 'general:changed',
  saveWorkspace: 'general:workspace',
  getTimeline: 'general:timeline:get',
  saveTimeline: 'general:timeline:save',
  getTimelineRecency: 'general:timeline:recency',
  timelineRecencyChanged: 'general:timeline:recency-changed',
  flushTimelines: 'general:timeline:flush-request',
  timelinesFlushed: 'general:timeline:flush-complete',
  openFolder: 'general:open-folder'
} as const
export interface GeneralApi {
  getGeneral(): Promise<GeneralSnapshot>
  updateGeneral(preferences: GeneralPreferences): Promise<GeneralPreferences>
  onGeneralChanged(listener: (preferences: GeneralPreferences) => void): () => void
  saveWorkspace(workspace: SavedWorkspace): Promise<void>
  getTimeline(conversationId: string): Promise<TimelineLayout>
  saveTimeline(conversationId: string, layout: TimelineLayout): Promise<void>
  getTimelineRecency(): Promise<TimelineRecency>
  onTimelineRecencyChanged(listener: (update: TimelineRecencyUpdate) => void): () => void
  onFlushTimelines(listener: (token: string) => void): () => void
  completeTimelineFlush(token: string, error?: string): void
  openStorageFolder(location: StorageLocation): Promise<void>
}
export function validGeneral(value: unknown): value is GeneralPreferences {
  if (!value || typeof value !== 'object') return false
  const p = value as GeneralPreferences
  return (
    ['Conversations', 'Tools', 'Library'].includes(p.startupPage) &&
    typeof p.restoreTabs === 'boolean' &&
    typeof p.confirmDeletion === 'boolean'
  )
}
export function validWorkspace(value: unknown): value is SavedWorkspace {
  if (!value || typeof value !== 'object') return false
  const w = value as SavedWorkspace
  const id = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,150}$/.test(v)
  return (
    Array.isArray(w.tabs) &&
    w.tabs.length <= 100 &&
    w.tabs.every(
      (tab) =>
        tab &&
        id(tab.id) &&
        ['navigation', 'retrieval', 'find', 'reconstruction', 'timeline', 'pack'].includes(
          tab.kind
        ) &&
        (tab.kind !== 'timeline' || id(tab.conversationId)) &&
        (tab.state === undefined || validToolState(tab.state))
    ) &&
    new Set(w.tabs.map((tab) => tab.id)).size === w.tabs.length &&
    (w.activeId === undefined || (id(w.activeId) && w.tabs.some((tab) => tab.id === w.activeId)))
  )
}
import { validToolState, type ToolTabState } from './tool-state'
import type { TimelineLayout, TimelineRecency, TimelineRecencyUpdate } from './timeline'
