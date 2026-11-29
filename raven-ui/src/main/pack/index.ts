import { BrowserWindow, dialog } from 'electron'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { basename, join, relative, isAbsolute } from 'node:path'
import type { RavenProcess } from '../backend/process'
import type { createProfiles } from '../profiles'
import type { createAppearancePreferences } from '../appearance'
import type { createTimelineStore } from '../timeline'
import { readPackTimelines, snapshotTimelines } from './timelines'
import {
  appearanceThemes,
  builtInThemes,
  themeNameKey,
  type ThemeDraft
} from '../../shared/appearance'
import {
  packChannels,
  type PackCatalog,
  type PackConflicts,
  type PackImportInput,
  type PackPreview,
  type PackSelection
} from '../../shared/pack'
import type { PackImportResult } from '../../shared/pack'
import type { Profile } from '../../shared/profiles'
import archiveHelper from './archive.py?asset&asarUnpack'

type Handle = (channel: string, handler: (...args: unknown[]) => unknown) => void
type Deps = {
  server: RavenProcess
  profiles: ReturnType<typeof createProfiles>
  appearance: ReturnType<typeof createAppearancePreferences>
  timelines: ReturnType<typeof createTimelineStore>
  blocked: () => string | undefined
  maintain: <T>(action: () => Promise<T>) => Promise<T>
  storageRoot: string
}

export async function runArchive<T>(python: string, args: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ['-B', archiveHelper], { windowsHide: true })
    let output = ''
    let failed = false
    child.stdin.on('error', () => {})
    child.on('error', () => reject(new Error('Could not start the pack storage helper.')))
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8')
      if (output.length > 16 * 1024 * 1024) {
        failed = true
        child.kill()
      }
    })
    // Errors are returned as JSON; do not write document paths or contents to logs.
    child.stderr.resume()
    child.once('close', (code) => {
      try {
        if (failed) throw new Error('The pack inventory is too large.')
        const reply = JSON.parse(output)
        if (code !== 0 || reply.error) throw new Error(reply.error || 'Pack storage failed.')
        resolve(reply.result)
      } catch (error) {
        reject(error)
      }
    })
    child.stdin.end(JSON.stringify(args))
  })
}

export function registerPackIpc(handle: Handle, deps: Deps): void {
  const { server, profiles, appearance, timelines } = deps
  const directory = join(deps.storageRoot, '.raven')
  const stages = new Map<string, PackPreview>()
  const jsonFiles = new Map<string, string>()
  const data = (profile: string): string => join(server.storage.home, profile, 'data')
  const stage = (token: string): string => join(directory, 'pack-staging', token)
  function run<T>(args: object): Promise<T> {
    return runArchive(server.storage.python, args)
  }
  function profile(id: unknown): Profile {
    const entry = profiles.snapshot().profiles.find((p) => p.id === id)
    if (!entry) throw new Error('Choose an existing profile.')
    return entry
  }
  function preview(token: unknown): PackPreview {
    const entry = typeof token === 'string' ? stages.get(token) : undefined
    if (!entry) throw new Error('Open the pack again to review its contents.')
    return entry
  }
  function guard(): void {
    const reason = deps.blocked()
    if (reason) throw new Error(reason.replace('switching profiles', 'packing or importing data'))
  }
  function themeConflicts(themes: ThemeDraft[]): PackConflicts['themes'] {
    const builtIns = new Set(builtInThemes.map((id) => themeNameKey(appearanceThemes[id].label)))
    const custom = new Set(appearance.get().customThemes.map((t) => themeNameKey(t.label)))
    return themes
      .filter((t) => builtIns.has(themeNameKey(t.label)) || custom.has(themeNameKey(t.label)))
      .map((t) => ({ label: t.label, builtIn: builtIns.has(themeNameKey(t.label)) }))
  }
  handle(packChannels.catalog, async (): Promise<PackCatalog> => ({
    ...(await run<Pick<PackCatalog, 'knowledges' | 'conversations'>>({
      command: 'catalog',
      data: data(profiles.activeId())
    })),
    ...profiles.snapshot(),
    themes: appearance.get().customThemes.map(({ id, label }) => ({ id, label }))
  }))
  handle(packChannels.pickJson, async () => {
    const selection = await dialog.showOpenDialog({
      title: 'Add JSON files to pack',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'JSON files', extensions: ['json'] }]
    })
    if (selection.canceled) return []
    return selection.filePaths.map((file) => {
      const id = randomUUID()
      jsonFiles.set(id, file)
      return { id, name: basename(file) }
    })
  })
  handle(packChannels.export, async (input) => {
    guard()
    const selection = input as PackSelection
    if (
      !selection ||
      ['knowledges', 'conversations', 'themes', 'json'].some((key) => {
        const values = selection[key as keyof PackSelection]
        return (
          !Array.isArray(values) ||
          values.length > 10000 ||
          values.some((v) => typeof v !== 'string') ||
          new Set(values).size !== values.length
        )
      })
    )
      throw new Error('Choose valid pack contents.')
    const themes = selection.themes.map((id) => {
      const found = appearance.get().customThemes.find((t) => t.id === id)
      if (!found) throw new Error('The theme list changed. Refresh and try again.')
      const { label, light, dark } = found
      return { label, light, dark }
    })
    const json = selection.json.map((id) => {
      const file = jsonFiles.get(id)
      if (!file) throw new Error('Select the JSON attachments again.')
      return file
    })
    const save = await dialog.showSaveDialog({
      title: 'Create Raven pack',
      defaultPath: 'Raven.raven',
      filters: [{ name: 'Raven pack', extensions: ['raven'] }]
    })
    if (save.canceled || !save.filePath) return undefined
    const inside = (root: string): boolean => {
      const child = relative(root, save.filePath!)
      return !child || (!child.startsWith('..') && !isAbsolute(child))
    }
    if (inside(directory) || inside(server.storage.home))
      throw new Error('Save the pack outside Raven’s internal storage folders.')
    guard()
    const work = join(directory, 'pack-staging')
    await mkdir(work, { recursive: true })
    const source = profile(profiles.activeId())
    const action = async (): Promise<unknown> =>
      run({
        command: 'export',
        data: data(source.id),
        output: save.filePath,
        work,
        profileName: source.name,
        knowledges: selection.knowledges,
        conversations: selection.conversations,
        timelines: await snapshotTimelines(timelines, source.id, selection.conversations),
        themes,
        json
      })
    await deps.maintain(() =>
      selection.knowledges.length || selection.conversations.length
        ? server.offline(action)
        : action()
    )
    return save.filePath
  })
  handle(packChannels.preview, async () => {
    const selection = await dialog.showOpenDialog({
      title: 'Open Raven pack',
      properties: ['openFile'],
      filters: [{ name: 'Raven pack', extensions: ['raven'] }]
    })
    if (selection.canceled || !selection.filePaths[0]) return undefined
    const token = randomUUID()
    const result = await run<Omit<PackPreview, 'token' | 'name'>>({
      command: 'preview',
      archive: selection.filePaths[0],
      stage: stage(token)
    })
    const entry = { ...result, token, name: basename(selection.filePaths[0]) }
    try {
      await readPackTimelines(
        stage(token),
        entry.conversations.map(({ id }) => id)
      )
    } catch (error) {
      await rm(stage(token), { recursive: true, force: true }).catch(() => {})
      throw error
    }
    stages.set(token, entry)
    return entry
  })
  handle(packChannels.conflicts, async (token, id): Promise<PackConflicts> => {
    const entry = preview(token)
    profile(id)
    return {
      ...(await run<Pick<PackConflicts, 'knowledges' | 'conversations'>>({
        command: 'conflicts',
        stage: stage(entry.token),
        data: data(id as string)
      })),
      themes: themeConflicts(entry.themes)
    }
  })
  handle(packChannels.discard, async (token) => {
    const entry = preview(token)
    stages.delete(entry.token)
    await rm(stage(entry.token), { recursive: true, force: true })
  })
  handle(packChannels.import, async (value) => {
    guard()
    const input = value as PackImportInput
    if (
      !input ||
      typeof input.force !== 'boolean' ||
      (input.copyRuntimeSettings !== undefined && typeof input.copyRuntimeSettings !== 'boolean') ||
      !['skip', 'rename', 'replace'].includes(input.themePolicy)
    )
      throw new Error('Review the import choices.')
    const entry = preview(input.token)
    let target = input.newProfileName ? undefined : profile(input.profileId)
    if (
      input.newProfileName !== undefined &&
      (typeof input.newProfileName !== 'string' || !input.newProfileName.trim())
    )
      throw new Error('Enter a new profile name.')
    const collision = target
      ? await run<Pick<PackConflicts, 'knowledges' | 'conversations'>>({
          command: 'conflicts',
          stage: stage(entry.token),
          data: data(target.id)
        })
      : { knowledges: [], conversations: [] }
    if (collision.knowledges.length || collision.conversations.length) {
      if (!input.force) throw new Error('Choose another profile or explicitly enable force import.')
      const confirmation = await dialog.showMessageBox({
        type: 'warning',
        title: 'Replace existing data?',
        message: `Force import into ${target!.name}?`,
        detail: `These resources will be replaced:\n${[...collision.knowledges.map((n) => `Knowledge: ${n}`), ...collision.conversations.map((n) => `Conversation: ${n}`)].join('\n')}\n\nThis may break existing scopes or references. Open workspace tabs will close. Backups are kept in .raven/pack-backups.`,
        buttons: ['Cancel', 'Force import'],
        defaultId: 0,
        cancelId: 0
      })
      if (confirmation.response !== 1) return undefined
    }
    guard()
    return deps.maintain(async () => {
      if (!target) {
        const before = new Set(profiles.snapshot().profiles.map((p) => p.id))
        target = profiles
          .create(input.newProfileName, input.copyRuntimeSettings ?? false)
          .profiles.find((p) => !before.has(p.id))!
      }
      const backup = join(
        directory,
        'pack-backups',
        `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}`
      )
      const action = async (): Promise<PackImportResult> => {
        const targetId = target!.id
        const conversationIds = entry.conversations.map(({ id }) => id)
        const importedTimelines = await readPackTimelines(stage(entry.token), conversationIds)
        const oldTimelines = await snapshotTimelines(timelines, targetId, conversationIds)
        await mkdir(backup, { recursive: true })
        const oldAppearance = JSON.stringify(appearance.get())
        await writeFile(join(backup, 'appearance.before.json'), oldAppearance, 'utf8')
        if (oldTimelines.layouts.length)
          await writeFile(
            join(backup, 'timelines.before.json'),
            JSON.stringify(oldTimelines),
            'utf8'
          )
        // The data helper owns a separate transaction folder, including rollback journal.
        let applied = false
        let timelinesApplied = false
        try {
          const result = await run<{ backup: string; jsonFolder?: string }>({
            command: 'apply',
            stage: stage(entry.token),
            data: data(targetId),
            backup: join(backup, 'data'),
            imports: join(directory, 'imports'),
            force: input.force
          })
          applied = true
          if (entry.themes.length) appearance.importThemes(entry.themes, input.themePolicy)
          if (importedTimelines.length) {
            await timelines.replace(targetId, importedTimelines)
            timelinesApplied = true
          }
          await writeFile(
            join(backup, 'complete.json'),
            JSON.stringify({ profileId: targetId, pack: entry.name }),
            'utf8'
          )
          stages.delete(entry.token)
          await rm(stage(entry.token), { recursive: true, force: true }).catch(() => {})
          return { profileName: target!.name, backup, jsonFolder: result.jsonFolder }
        } catch (error) {
          if (applied) {
            const rollback = await Promise.allSettled([
              run({ command: 'rollback', backup: join(backup, 'data') }),
              timelinesApplied
                ? timelines.replace(targetId, oldTimelines.layouts)
                : Promise.resolve(),
              Promise.resolve().then(() => appearance.restore(JSON.parse(oldAppearance)))
            ])
            if (rollback.some((result) => result.status === 'rejected'))
              throw new Error(`Pack import failed and rollback was incomplete. Backup: ${backup}`, {
                cause: error
              })
          }
          throw error
        }
      }
      const hasData = entry.knowledges.length > 0 || entry.conversations.length > 0
      if (hasData && target.id === profiles.activeId()) {
        for (const window of BrowserWindow.getAllWindows())
          window.webContents.send(packChannels.changed, { profileId: target.id })
        // Give the renderer a chance to drop mounted readers before stopping RAVEN.
      }
      return hasData ? server.offline(action) : action()
    })
  })
}
