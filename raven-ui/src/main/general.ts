import { BrowserWindow, ipcMain, shell } from 'electron'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createTimelineStore } from './timeline'
import {
  defaultGeneralPreferences,
  generalChannels,
  validGeneral,
  validWorkspace,
  type GeneralPreferences,
  type SavedWorkspace,
  type StorageLocation
} from '../shared/general'

export function createGeneralStore(
  directory: string,
  timelineDirectory: string
): {
  get: () => GeneralPreferences
  update: (value: unknown) => GeneralPreferences
  workspace: (profile: string) => SavedWorkspace
  saveWorkspace: (profile: string, value: unknown) => void
  timelines: ReturnType<typeof createTimelineStore>
} {
  const file = join(directory, 'general.json')
  function read(path: string): unknown {
    try {
      return JSON.parse(readFileSync(path, 'utf8'))
    } catch {
      return undefined
    }
  }
  function write(path: string, value: unknown): void {
    mkdirSync(dirname(path), { recursive: true })
    const temporary = `${path}.${randomUUID()}.tmp`
    try {
      writeFileSync(temporary, JSON.stringify(value, null, 2), 'utf8')
      renameSync(temporary, path)
    } finally {
      rmSync(temporary, { force: true })
    }
  }
  const saved = read(file)
  let preferences: GeneralPreferences = validGeneral(saved)
    ? saved
    : { ...defaultGeneralPreferences }
  if (!validGeneral(saved)) write(file, preferences)
  const workspaceFile = (profile: string): string => {
    if (!/^[\w-]{1,100}$/.test(profile)) throw new Error('Invalid profile.')
    return join(directory, 'workspaces', `${profile}.json`)
  }
  return {
    timelines: createTimelineStore(timelineDirectory, (update) => {
      for (const window of BrowserWindow.getAllWindows())
        window.webContents.send(generalChannels.timelineRecencyChanged, update)
    }),
    get: () => ({ ...preferences }),
    update(value: unknown): GeneralPreferences {
      if (!validGeneral(value)) throw new Error('Invalid general preferences.')
      const next = {
        startupPage: value.startupPage,
        restoreTabs: value.restoreTabs,
        confirmDeletion: value.confirmDeletion
      }
      write(file, next)
      preferences = next
      return { ...next }
    },
    workspace(profile: string): SavedWorkspace {
      const value = read(workspaceFile(profile))
      return validWorkspace(value) ? value : { tabs: [] }
    },
    saveWorkspace(profile: string, value: unknown): void {
      if (!validWorkspace(value)) throw new Error('Invalid workspace tabs.')
      write(workspaceFile(profile), {
        tabs: value.tabs.map(({ id, kind, conversationId, state }) => ({
          id,
          kind,
          ...(kind === 'timeline' ? { conversationId } : {}),
          ...(kind !== 'timeline' && state ? { state } : {})
        })),
        activeId: value.activeId
      })
    }
  }
}

export function registerGeneralIpc(
  store: ReturnType<typeof createGeneralStore>,
  rendererUrl: string,
  activeProfile: () => string,
  paths: Record<StorageLocation, string>
): void {
  for (const channel of [
    generalChannels.get,
    generalChannels.update,
    generalChannels.saveWorkspace,
    generalChannels.getTimeline,
    generalChannels.saveTimeline,
    generalChannels.getTimelineRecency,
    generalChannels.openFolder
  ]) {
    ipcMain.handle(channel, async (event, context, value: unknown, layout: unknown) => {
      if (
        !BrowserWindow.fromWebContents(event.sender) ||
        event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url.split('#')[0] !== rendererUrl.split('#')[0] ||
        context?.profileId !== activeProfile()
      )
        throw new Error('This page cannot access Raven preferences.')
      if (channel === generalChannels.get)
        return { preferences: store.get(), paths, workspace: store.workspace(activeProfile()) }
      if (channel === generalChannels.update) {
        const next = store.update(value)
        for (const window of BrowserWindow.getAllWindows())
          window.webContents.send(generalChannels.changed, next)
        return next
      }
      if (channel === generalChannels.saveWorkspace)
        return store.saveWorkspace(activeProfile(), value)
      if (channel === generalChannels.getTimelineRecency)
        return store.timelines.listRecency(activeProfile())
      if (channel === generalChannels.getTimeline || channel === generalChannels.saveTimeline) {
        if (typeof value !== 'string') throw new Error('Choose a conversation.')
        return channel === generalChannels.getTimeline
          ? store.timelines.get(activeProfile(), value)
          : store.timelines.save(activeProfile(), value, layout)
      }
      if (typeof value !== 'string' || !Object.hasOwn(paths, value))
        throw new Error('Choose a Raven storage folder.')
      const path = paths[value as StorageLocation]
      mkdirSync(path, { recursive: true })
      const error = await shell.openPath(path)
      if (error) throw new Error(error)
    })
  }
}
