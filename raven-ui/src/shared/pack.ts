import type { ThemeDraft } from './appearance'
import type { Profile } from './profiles'

export const packChannels = {
  catalog: 'pack:catalog',
  pickJson: 'pack:pick-json',
  export: 'pack:export',
  preview: 'pack:preview',
  conflicts: 'pack:conflicts',
  import: 'pack:import',
  discard: 'pack:discard',
  changed: 'pack:changed'
} as const
export type PackResource = { id: string; label: string }
export type PackCatalog = {
  knowledges: PackResource[]
  conversations: PackResource[]
  themes: { id: string; label: string }[]
  profiles: Profile[]
  activeId: string
}
export type PackJsonFile = { id: string; name: string }
export type PackSelection = {
  knowledges: string[]
  conversations: string[]
  themes: string[]
  json: string[]
}
export type PackPreview = {
  token: string
  name: string
  createdAt: string
  sourceProfile: string
  knowledges: PackResource[]
  conversations: PackResource[]
  themes: ThemeDraft[]
  json: string[]
  bytes: number
}
export type PackConflicts = {
  knowledges: string[]
  conversations: string[]
  themes: { label: string; builtIn: boolean }[]
}
export type PackImportInput = {
  token: string
  profileId: string
  newProfileName?: string
  copyRuntimeSettings?: boolean
  force: boolean
  themePolicy: 'skip' | 'rename' | 'replace'
}
export type PackImportResult = { profileName: string; backup?: string; jsonFolder?: string }
export interface PackApi {
  getPackCatalog(): Promise<PackCatalog>
  pickPackJson(): Promise<PackJsonFile[]>
  exportPack(selection: PackSelection): Promise<string | undefined>
  previewPack(): Promise<PackPreview | undefined>
  getPackConflicts(token: string, profileId: string): Promise<PackConflicts>
  importPack(input: PackImportInput): Promise<PackImportResult | undefined>
  discardPack(token: string): Promise<void>
  onPackChanged(listener: (value: { profileId: string }) => void): () => void
}
