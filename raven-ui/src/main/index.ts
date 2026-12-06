import {
  app,
  clipboard,
  shell,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  MenuItem,
  nativeTheme,
  type IpcMainInvokeEvent
} from 'electron'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../build/icon.png?asset'
import { RavenProcess } from './backend/process'
import { registerBackendIpc } from './backend/ipc'
import { createStatusHistory } from './backend/status-history'
import {
  backendChannels,
  defaultQuickAccessSection,
  type QuickAccessRoute,
  type QuickAccessSection
} from '../shared/backend'
import { configureDevelopmentPaths, configurePortablePaths } from './development-paths'
import { createRuntimeBootstrap } from './bootstrap'
import { createBootstrapPreview } from './bootstrap-preview'
import { cleanSetupOutput, saveBootstrapFailure } from './bootstrap-log'
import {
  bootstrapChannels,
  type BootstrapActivity,
  type BootstrapPackageActivity,
  type BootstrapState
} from '../shared/bootstrap'
import { appearanceThemes, blendTheme, findTheme } from '../shared/appearance'
import { createAppearancePreferences } from './appearance'
import { createProfiles } from './profiles'
import { createGeneralStore, registerGeneralIpc } from './general'
import { createTimelineWindowFlusher } from './timelines/window-flush'
import { configureWindowView, registerWindowView } from './window-view'
import { legalTexts } from './legal-texts'
import { registerWindowShortcuts } from './window-shortcuts'
import { registerMacApplicationMenu } from './mac-application-menu'

let generalStore: ReturnType<typeof createGeneralStore> | undefined
let timelineWindows: ReturnType<typeof createTimelineWindowFlusher> | undefined

async function confirmDiscardTimelineChanges(error: unknown): Promise<boolean> {
  const result = await dialog.showMessageBox({
    type: 'error',
    title: 'Could not save timelines',
    message: 'The latest timeline changes could not be saved.',
    detail: `${error instanceof Error ? error.message : String(error)}\n\nKeep Raven open to retry saving, or close without those changes.`,
    buttons: ['Keep app open', 'Close without saving'],
    defaultId: 0,
    cancelId: 0
  })
  return result.response === 1
}

async function flushTimelineWindow(window: BrowserWindow): Promise<void> {
  if (window.webContents.getURL() === bootstrapUrl) return
  let failure: unknown
  try {
    await timelineWindows?.flush(window)
  } catch (error) {
    failure = error
  }
  try {
    await generalStore?.timelines.flush()
  } catch (error) {
    failure ??= error
  }
  if (failure) throw failure
}

const projectRoot = join(app.getAppPath(), '..')
const executable = app.getPath('exe')
const appImage = process.platform === 'linux' ? process.env.APPIMAGE : undefined
const storageRoot = app.isPackaged
  ? process.platform === 'darwin'
    ? resolve(dirname(executable), '../../..')
    : dirname(appImage && isAbsolute(appImage) ? appImage : executable)
  : projectRoot
let pathError: unknown
try {
  if (app.isPackaged) configurePortablePaths(storageRoot)
  else configureDevelopmentPaths(projectRoot)
} catch (error) {
  pathError = error
}
if (app.isPackaged && !pathError && !app.requestSingleInstanceLock()) app.exit(0)

const windowInitialWidth = 1280
const windowInitialHeight = 800
const windowMinWidth = 900
const windowMinHeight = 560
const quickAccessHeight = 620
const quickAccessWidth = Math.round((quickAccessHeight * windowInitialWidth) / windowInitialHeight)
const titleBarHeight = 36
const rendererFile = join(__dirname, '../renderer/index.html')
const developmentUrl = is.dev ? process.env.ELECTRON_RENDERER_URL : undefined
const rendererUrl = developmentUrl ? new URL(developmentUrl).href : pathToFileURL(rendererFile).href
const quickAccessUrl = new URL('#quick-access', rendererUrl).href
const setupLocation = new URL(rendererUrl)
setupLocation.searchParams.set('bootstrap', '1')
const bootstrapUrl = setupLocation.href
const statusHistory = createStatusHistory((entry) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(backendChannels.statusHistoryChanged, entry)
  }
})
const backend = new RavenProcess((status) => {
  statusHistory.recordStartup(status)
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(backendChannels.statusChanged, status)
  }
})
const appearance = createAppearancePreferences((settings) => {
  nativeTheme.themeSource = settings.mode
  updateWindowTheme()
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(backendChannels.appearanceChanged, settings)
  }
})
let quickAccessWindow: BrowserWindow | undefined
let quickAccessRoute: QuickAccessRoute = { section: defaultQuickAccessSection, revision: 0 }

function getMainWindow(): BrowserWindow | undefined {
  return BrowserWindow.getAllWindows().find((window) => window !== quickAccessWindow)
}

function requireMainWindow(event: IpcMainInvokeEvent, url = rendererUrl): BrowserWindow {
  const window = getMainWindow()
  if (
    !window ||
    event.sender !== window.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    event.senderFrame.url !== url
  ) {
    throw new Error('This page cannot control the RAVEN window.')
  }
  return window
}

function closeQuickAccess(): void {
  if (!quickAccessWindow) return
  const wasFocused = quickAccessWindow.isFocused()
  const parent = quickAccessWindow.getParentWindow()
  quickAccessWindow.hide()
  if (wasFocused && parent && !parent.isDestroyed()) parent.focus()
}

function openQuickAccess(
  section: QuickAccessSection = defaultQuickAccessSection,
  knowledge?: string
): void {
  quickAccessRoute = { section, knowledge, revision: quickAccessRoute.revision + 1 }
  if (quickAccessWindow) {
    quickAccessWindow.webContents.send(backendChannels.quickAccessRouteChanged, quickAccessRoute)
    if (!quickAccessWindow.webContents.isLoading()) {
      quickAccessWindow.show()
      quickAccessWindow.focus()
    }
    return
  }

  const parent = getMainWindow()
  if (!parent) return

  const window = new BrowserWindow({
    parent,
    modal: false,
    skipTaskbar: true,
    width: quickAccessWidth,
    height: quickAccessHeight,
    minWidth: 480,
    minHeight: 360,
    frame: false,
    show: false,
    title: 'RAVEN Quick Access',
    icon,
    backgroundColor: getWindowTheme().backgroundColor,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  quickAccessWindow = window
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.once('ready-to-show', () => window.show())
  window.on('close', (event) => {
    if (shutdownStarted) return
    event.preventDefault()
    closeQuickAccess()
  })
  window.on('closed', () => {
    quickAccessWindow = undefined
  })
  void window.loadURL(quickAccessUrl)
}

function getWindowTheme(): {
  backgroundColor: string
  titleBarOverlay: { color: string; symbolColor: string; height: number }
} {
  const settings = appearance.get()
  const theme = blendTheme(
    findTheme(settings, settings.theme) ?? appearanceThemes.raven,
    settings.weight
  )
  const colors = nativeTheme.shouldUseDarkColors ? theme.dark : theme.light
  return {
    backgroundColor: colors.background,
    titleBarOverlay: {
      color: colors['background-soft'],
      symbolColor: colors.text,
      height: titleBarHeight
    }
  }
}

function updateWindowTheme(): void {
  const { backgroundColor, titleBarOverlay } = getWindowTheme()
  for (const window of BrowserWindow.getAllWindows()) {
    window.setBackgroundColor(backgroundColor)
    if (window !== quickAccessWindow && process.platform !== 'darwin') {
      window.setTitleBarOverlay(titleBarOverlay)
    }
  }
}

function createWindow(url = rendererUrl): void {
  const { backgroundColor, titleBarOverlay } = getWindowTheme()
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: windowInitialWidth,
    height: windowInitialHeight,
    minWidth: windowMinWidth,
    minHeight: windowMinHeight,
    show: false,
    title: 'RAVEN',
    icon,
    autoHideMenuBar: true,
    backgroundColor,
    titleBarStyle: 'hidden',
    ...(process.platform !== 'darwin' ? { titleBarOverlay } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  configureWindowView(mainWindow)
  registerWindowShortcuts(mainWindow, bootstrapUrl)
  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })
  mainWindow.on('closed', () => quickAccessWindow?.destroy())
  let preparingClose = false
  let allowClose = false
  mainWindow.on('close', (event) => {
    if (shutdownComplete || allowClose) return
    event.preventDefault()
    if (preparingClose || shutdownStarted) return
    preparingClose = true
    void (async () => {
      try {
        await flushTimelineWindow(mainWindow)
        if (shutdownStarted) return
        allowClose = true
        mainWindow.close()
      } catch (error) {
        if (shutdownStarted) return
        if (await confirmDiscardTimelineChanges(error)) {
          await generalStore?.timelines.flush().catch(() => undefined)
          generalStore?.timelines.discardFailures()
          allowClose = true
          mainWindow.close()
        }
      } finally {
        preparingClose = false
      }
    })().catch((error) => console.error('Could not close the workspace:', error))
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  void mainWindow.loadURL(url)
}

function registerWorkspaceMenuAccelerators(): void {
  const menu = Menu.getApplicationMenu() ?? new Menu()
  const viewMenu = menu.items.find(
    (item) => item.role === 'viewMenu' || item.label === 'View'
  )?.submenu
  const commandMenu = viewMenu ?? new Menu()
  for (const [label, accelerator, channel] of [
    ['Focus Command Palette', 'CommandOrControl+P', backendChannels.focusCommandPalette],
    ['Toggle Status History', 'CommandOrControl+J', backendChannels.toggleStatusHistory]
  ]) {
    commandMenu.append(
      new MenuItem({
        label,
        accelerator,
        click: () => {
          const mainWindow = getMainWindow()
          if (mainWindow) {
            mainWindow.focus()
            mainWindow.webContents.send(channel)
          }
        }
      })
    )
  }
  if (!viewMenu) menu.append(new MenuItem({ label: 'Commands', submenu: commandMenu }))
  Menu.setApplicationMenu(menu)
}

async function initialize(): Promise<void> {
  if (pathError) {
    dialog.showErrorBox(
      'Raven needs a writable folder',
      `Move Raven to a writable folder and open it again.\n\n${String(pathError)}`
    )
    app.exit(1)
    return
  }

  electronApp.setAppUserModelId('com.noomexai.raven')
  if (process.platform === 'darwin') {
    app.dock?.setIcon(icon)
    registerMacApplicationMenu(getMainWindow, requireMainWindow, rendererUrl)
  }
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })
  nativeTheme.on('updated', updateWindowTheme)

  const previewSetup = Boolean(developmentUrl && process.argv.includes('--setup-preview'))
  const runtime = app.isPackaged ? createRuntimeBootstrap(storageRoot) : undefined
  let setup: BootstrapState = previewSetup
    ? createBootstrapPreview(storageRoot)
    : { stage: 'checking', repair: runtime?.hasPreviousSetup() ?? false, paths: runtime?.paths }
  if (runtime || previewSetup) {
    ipcMain.handle(bootstrapChannels.get, (event) => {
      requireMainWindow(event, bootstrapUrl)
      return setup
    })
  }
  if (previewSetup) {
    createWindow(bootstrapUrl)
    app.on('activate', () => {
      if (!getMainWindow()) createWindow(bootstrapUrl)
    })
    return
  }

  const ravenHome = runtime?.paths.data ?? join(storageRoot, 'raven-dev-home')
  const logs = join(storageRoot, '.raven', 'logs')
  const profiles = createProfiles(
    join(storageRoot, '.raven', 'profiles', 'profiles.json'),
    ravenHome
  )
  statusHistory.selectProfile(profiles.activeId())
  const appearanceDirectory = join(storageRoot, '.raven', 'appearence')
  appearance.load(join(appearanceDirectory, 'appearance.json'))
  generalStore = createGeneralStore(
    join(storageRoot, '.raven', 'preferences'),
    join(storageRoot, '.raven', 'timelines')
  )
  timelineWindows = createTimelineWindowFlusher()
  registerWindowView(requireMainWindow)
  ipcMain.handle(backendChannels.closeWindow, (event) => {
    requireMainWindow(event).close()
  })
  ipcMain.handle(backendChannels.closeQuickAccess, (event) => {
    if (
      !quickAccessWindow ||
      event.sender !== quickAccessWindow.webContents ||
      event.senderFrame !== event.sender.mainFrame ||
      event.senderFrame.url !== quickAccessUrl
    ) {
      throw new Error('This page cannot control the RAVEN Quick Access window.')
    }
    closeQuickAccess()
  })
  ipcMain.handle(backendChannels.legalText, (event, document: unknown) => {
    requireMainWindow(event)
    if (document !== 'license' && document !== 'third-party-notices')
      throw new Error('Unknown legal document.')
    return legalTexts[document]
  })
  ipcMain.handle(backendChannels.clipboardText, (event, text?: unknown) => {
    requireMainWindow(event)
    if (text === undefined) return clipboard.readText()
    if (typeof text !== 'string') throw new Error('Expected clipboard text.')
    return clipboard.writeText(text)
  })
  registerGeneralIpc(generalStore, rendererUrl, profiles.activeId, {
    home: ravenHome,
    appearance: appearanceDirectory,
    logs
  })
  if (process.platform !== 'darwin') registerWorkspaceMenuAccelerators()

  registerBackendIpc(
    backend,
    rendererUrl,
    {
      open: openQuickAccess,
      reset: () => {
        // Quick Access pins its profile at preload, so reopen it with a fresh renderer.
        quickAccessWindow?.destroy()
        quickAccessRoute = {
          section: defaultQuickAccessSection,
          revision: quickAccessRoute.revision + 1
        }
      },
      route: () => quickAccessRoute
    },
    statusHistory,
    appearance,
    profiles,
    generalStore.timelines,
    storageRoot
  )
  statusHistory.recordStartup(backend.status)
  let showingSetup = false
  const publishSetup = (state: BootstrapState): void => {
    setup = state
    const window = getMainWindow()
    if (window && !window.isDestroyed()) window.webContents.send(bootstrapChannels.changed, state)
  }
  function runSetup(): void {
    if (!runtime || setupRun || shutdownStarted) return
    const controller = new AbortController()
    const { signal } = controller
    const reportOutput = (line: string, packageName?: string): void => {
      if (signal.aborted) return
      const message = cleanSetupOutput(line)
      if (!message) return
      const output = [...(setup.output ?? []), message].slice(-200)
      const activity = setup.activity ?? []
      const index = packageName
        ? activity.findIndex((item) => item.kind === 'package' && item.name === packageName)
        : -1
      const packageItem = activity[index]
      if (packageItem?.kind === 'package') {
        const nextActivity = [...activity]
        nextActivity[index] = { ...packageItem, lines: [...(packageItem.lines ?? []), message] }
        publishSetup({ ...setup, output, activity: nextActivity })
        return
      }
      const last = activity.at(-1)
      const item: BootstrapActivity = {
        kind: 'output',
        lines: last?.kind === 'output' ? [...last.lines, message].slice(-200) : [message]
      }
      publishSetup({
        ...setup,
        output,
        activity: last?.kind === 'output' ? [...activity.slice(0, -1), item] : [...activity, item]
      })
    }
    const reportPackage = (update: BootstrapPackageActivity): void => {
      if (signal.aborted) return
      const activity = [...(setup.activity ?? [])]
      const index = activity.findIndex(
        (item) => item.kind === 'package' && item.name === update.name
      )
      const previous = activity[index]
      const item: BootstrapActivity = {
        kind: 'package',
        ...update,
        lines: previous?.kind === 'package' ? previous.lines : undefined,
        download: update.download ?? (previous?.kind === 'package' ? previous.download : undefined)
      }
      if (index < 0) activity.push(item)
      else activity[index] = item
      publishSetup({ ...setup, activity })
    }
    const promise = (async (): Promise<void> => {
      publishSetup({
        stage: 'checking',
        repair: setup.repair,
        paths: runtime.paths,
        startedAt: Date.now()
      })
      try {
        if (backend.status.state === 'unavailable') await backend.stop(true)
        const interpreter = await runtime.install(
          signal,
          (stage) => publishSetup({ ...setup, stage }),
          reportOutput,
          reportPackage,
          (packageProgress) => publishSetup({ ...setup, packageProgress })
        )
        signal.throwIfAborted()
        publishSetup({ ...setup, stage: 'backend' })
        backend.start(interpreter, ravenHome, logs, reportOutput)
        while (backend.status.state === 'starting') await delay(200, undefined, { signal })
        if (backend.status.state === 'unavailable') throw new Error(backend.status.message)
        signal.throwIfAborted()
        await getMainWindow()?.loadURL(rendererUrl)
        showingSetup = false
      } catch (error) {
        if (signal.aborted) return
        const failed = {
          ...setup,
          error:
            cleanSetupOutput(error instanceof Error ? error.message : String(error)) ||
            'Raven setup failed.'
        }
        const failureLog = await saveBootstrapFailure(logs, app.getVersion(), failed)
        if (!signal.aborted) publishSetup({ ...failed, failureLog })
      }
    })().finally(() => {
      setupRun = undefined
    })
    setupRun = { controller, promise }
  }

  if (runtime) {
    ipcMain.handle(bootstrapChannels.retry, (event) => {
      requireMainWindow(event, bootstrapUrl)
      runSetup()
    })
  }

  const interpreter = runtime
    ? await runtime.readyInterpreter(AbortSignal.timeout(20_000)).catch(() => undefined)
    : (process.env.RAVEN_PYTHON ??
      join(
        projectRoot,
        'venv',
        ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python'])
      ))
  if (interpreter) backend.start(interpreter, ravenHome, logs)
  showingSetup = !interpreter
  createWindow(showingSetup ? bootstrapUrl : rendererUrl)
  if (showingSetup) runSetup()

  app.on('second-instance', () => {
    const window = getMainWindow()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(showingSetup ? bootstrapUrl : rendererUrl)
    }
  })
}

void app
  .whenReady()
  .then(initialize)
  .catch((error: unknown) => {
    dialog.showErrorBox('Raven could not start', String(error))
    app.exit(1)
  })

let shutdownStarted = false
let shutdownComplete = false
let setupRun: { controller: AbortController; promise: Promise<void> } | undefined
app.on('before-quit', (event) => {
  if (shutdownComplete) return
  event.preventDefault()
  if (shutdownStarted) return
  shutdownStarted = true
  void (async () => {
    try {
      setupRun?.controller.abort()
      await setupRun?.promise
      for (const window of BrowserWindow.getAllWindows()) await flushTimelineWindow(window)
      await backend.stop().catch((error) => console.error('Could not stop the backend:', error))
      // Stopping a running turn can produce a final layout update.
      for (const window of BrowserWindow.getAllWindows()) await flushTimelineWindow(window)
      await generalStore?.timelines.close()
    } catch (error) {
      if (!(await confirmDiscardTimelineChanges(error))) {
        shutdownStarted = false
        return
      }
      await generalStore?.timelines
        .close(true)
        .catch((failure) => console.error('Could not close timeline storage:', failure))
      await backend.stop().catch(() => undefined)
    }
    timelineWindows?.dispose()
    shutdownComplete = true
    app.quit()
  })().catch((error) => {
    shutdownStarted = false
    console.error('Could not finish saving before exit:', error)
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
