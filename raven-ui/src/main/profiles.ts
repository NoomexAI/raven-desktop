import { randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { defaultProfileId, type Profile, type ProfileSnapshot } from '../shared/profiles'

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function createProfiles(
  file: string,
  home: string
): {
  activeId: () => string
  snapshot: () => ProfileSnapshot
  create: (name: unknown, copyRuntime: unknown) => ProfileSnapshot
  select: (id: unknown) => void
  rename: (id: unknown, name: unknown) => ProfileSnapshot
  remove: (id: unknown, trash: (directory: string) => Promise<void>) => Promise<ProfileSnapshot>
} {
  let activeId = defaultProfileId
  let profiles: Profile[] = [
    { id: defaultProfileId, name: 'Default', createdAt: new Date().toISOString() }
  ]
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    if (
      saved.version !== 1 ||
      !Array.isArray(saved.profiles) ||
      !saved.profiles.length ||
      saved.profiles.some(
        (profile: Profile) =>
          !uuidPattern.test(profile.id) ||
          typeof profile.name !== 'string' ||
          !profile.name.trim() ||
          typeof profile.createdAt !== 'string'
      ) ||
      new Set(saved.profiles.map((profile: Profile) => profile.id)).size !==
        saved.profiles.length ||
      !saved.profiles.some((profile: Profile) => profile.id === saved.activeId)
    )
      throw new Error(
        'The saved profiles file is invalid. Restore a valid .raven/profiles/profiles.json before starting Raven.'
      )
    profiles = saved.profiles
    activeId = saved.activeId
  }
  // Existing user roots remain available even if their profile catalog was never created.
  if (existsSync(home))
    for (const entry of readdirSync(home, { withFileTypes: true })) {
      if (
        entry.isDirectory() &&
        uuidPattern.test(entry.name) &&
        !profiles.some((profile) => profile.id === entry.name)
      )
        profiles.push({
          id: entry.name,
          name: `Profile ${entry.name.slice(0, 8)}`,
          createdAt: new Date().toISOString()
        })
    }
  function save(nextProfiles: Profile[], nextActive = activeId): void {
    const temporary = `${file}.${randomUUID()}.tmp`
    mkdirSync(dirname(file), { recursive: true })
    try {
      writeFileSync(
        temporary,
        JSON.stringify({ version: 1, activeId: nextActive, profiles: nextProfiles }, null, 2),
        'utf8'
      )
      renameSync(temporary, file)
    } finally {
      rmSync(temporary, { force: true })
    }
    profiles = nextProfiles
    activeId = nextActive
  }
  save(profiles)
  function snapshot(): ProfileSnapshot {
    return { activeId, profiles: profiles.map((profile) => ({ ...profile })) }
  }
  function profile(id: unknown): Profile {
    const entry = profiles.find((entry) => entry.id === id)
    if (!entry) throw new Error('Choose an existing profile.')
    return entry
  }
  function editable(id: unknown): Profile {
    const entry = profile(id)
    if (entry.id === defaultProfileId)
      throw new Error('The default profile cannot be renamed or deleted.')
    return entry
  }
  function profileName(name: unknown, exceptId?: string): string {
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 80 ||
      Array.from(name).some((character) => character.charCodeAt(0) < 32)
    )
      throw new Error('Enter a profile name between 1 and 80 characters.')
    const label = name.trim().normalize('NFC')
    if (
      profiles.some(
        (entry) =>
          entry.id !== exceptId &&
          entry.name.normalize('NFC').toLocaleLowerCase() === label.toLocaleLowerCase()
      )
    )
      throw new Error('A profile with that name already exists.')
    return label
  }
  return {
    activeId: () => activeId,
    snapshot,
    create(name, copyRuntime) {
      const label = profileName(name)
      if (typeof copyRuntime !== 'boolean')
        throw new Error('Choose whether to copy runtime settings.')
      const id = randomUUID()
      const runtimePath = (user: string): string =>
        join(home, user, 'runtime_settings', 'runtime_settings.json')
      let createdRuntime: string | undefined
      if (copyRuntime) {
        const source = runtimePath(activeId)
        if (!existsSync(source))
          throw new Error(
            'The current profile has no saved runtime settings to copy. Open Configuration first, then try again.'
          )
        const data = readFileSync(source, 'utf8')
        JSON.parse(data)
        createdRuntime = runtimePath(id)
        mkdirSync(dirname(createdRuntime), { recursive: true })
        writeFileSync(createdRuntime, data, { encoding: 'utf8', flag: 'wx' })
      }
      try {
        save([...profiles, { id, name: label, createdAt: new Date().toISOString() }])
      } catch (error) {
        if (createdRuntime) rmSync(createdRuntime, { force: true })
        throw error
      }
      return snapshot()
    },
    select(id) {
      if (typeof id !== 'string' || !profiles.some((profile) => profile.id === id))
        throw new Error('Choose an existing profile.')
      save(profiles, id)
    },
    rename(id, name) {
      const entry = editable(id)
      const label = profileName(name, entry.id)
      save(
        profiles.map((profile) => (profile.id === entry.id ? { ...profile, name: label } : profile))
      )
      return snapshot()
    },
    async remove(id, trash) {
      const entry = editable(id)
      if (entry.id === activeId) throw new Error('Switch away from the profile before deleting it.')
      // Only one UUID directory directly under the configured home may be removed.
      const root = resolve(home)
      const directory = resolve(root, entry.id)
      if (!uuidPattern.test(entry.id) || relative(root, directory) !== entry.id)
        throw new Error('Invalid profile directory.')
      if (existsSync(directory)) {
        const info = lstatSync(directory)
        if (
          !info.isDirectory() ||
          info.isSymbolicLink() ||
          relative(realpathSync(root), realpathSync(directory)) !== entry.id
        )
          throw new Error('Linked or external profile folders cannot be deleted.')
      }
      const previous = profiles
      // Persist first: if the app exits before trashing, discovery can recover the intact folder.
      save(profiles.filter((profile) => profile.id !== entry.id))
      try {
        if (existsSync(directory)) await trash(directory)
      } catch (error) {
        save(previous)
        throw error
      }
      return snapshot()
    }
  }
}
