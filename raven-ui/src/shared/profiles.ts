export const defaultProfileId = '00000000-0000-0000-0000-000000000001'
export type Profile = { id: string; name: string; createdAt: string }
export type ProfileResourceCounts = {
  knowledges: number | null
  conversations: number | null
}
export type ProfileSnapshot = {
  activeId: string
  profiles: Profile[]
  switchBlockedReason?: string
}
export const profileChannels = {
  list: 'profiles:list',
  resourceCounts: 'profiles:resource-counts',
  create: 'profiles:create',
  switch: 'profiles:switch',
  rename: 'profiles:rename',
  delete: 'profiles:delete',
  changed: 'profiles:changed'
} as const
export interface ProfilesApi {
  getProfiles(): Promise<ProfileSnapshot>
  getProfileResourceCounts(): Promise<Record<string, ProfileResourceCounts>>
  createProfile(name: string, copyRuntimeSettings: boolean): Promise<ProfileSnapshot>
  switchProfile(id: string): Promise<void>
  renameProfile(id: string, name: string): Promise<ProfileSnapshot>
  deleteProfile(id: string): Promise<ProfileSnapshot>
  onProfilesChanged(listener: (snapshot: ProfileSnapshot) => void): () => void
}
