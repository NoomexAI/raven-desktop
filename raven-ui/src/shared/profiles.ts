export const defaultProfileId = '00000000-0000-0000-0000-000000000001'
export type Profile = { id: string; name: string; createdAt: string }
export type ProfileSnapshot = {
  activeId: string
  profiles: Profile[]
  switchBlockedReason?: string
}
export const profileChannels = {
  list: 'profiles:list',
  create: 'profiles:create',
  switch: 'profiles:switch'
} as const
export interface ProfilesApi {
  getProfiles(): Promise<ProfileSnapshot>
  createProfile(name: string, copyRuntimeSettings: boolean): Promise<ProfileSnapshot>
  switchProfile(id: string): Promise<void>
}
