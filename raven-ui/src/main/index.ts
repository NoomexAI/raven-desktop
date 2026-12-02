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
import { dirname, join } from 'path'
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
import { configureDevelopmentPaths } from './development-paths'
import { appearanceThemes, blendTheme, findTheme } from '../shared/appearance'
import { createAppearancePreferences } from './appearance'
import { createProfiles } from './profiles'
import { createGeneralStore, registerGeneralIpc } from './general'
import { createTimelineWindowFlusher } from './timelines/window-flush'
import { configureWindowView, registerWindowView } from './window-view'
import { legalTexts } from './legal-texts'
import { registerWindowShortcuts } from './window-shortcuts'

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
if (!app.isPackaged) configureDevelopmentPaths(projectRoot)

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

function requireMainWindow(event: IpcMainInvokeEvent): BrowserWindow {
  const window = getMainWindow()
  if (
    !window ||
    event.sender !== window.webContents ||
    event.senderFrame !== event.sender.mainFrame ||
    event.senderFrame.url !== rendererUrl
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

function createWindow(): void {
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
  registerWindowShortcuts(mainWindow)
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

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (developmentUrl) {
    mainWindow.loadURL(developmentUrl)
  } else {
    mainWindow.loadFile(rendererFile)
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  const storageRoot = app.isPackaged ? dirname(app.getPath('exe')) : projectRoot
  const ravenHome = app.isPackaged
    ? join(app.getPath('userData'), 'raven-home')
    : join(projectRoot, 'raven-dev-home')
  const profiles = createProfiles(
    join(storageRoot, '.raven', 'profiles', 'profiles.json'),
    ravenHome
  )
  statusHistory.selectProfile(profiles.activeId())
  const appearanceDirectory = join(
    app.isPackaged ? dirname(app.getPath('exe')) : projectRoot,
    '.raven',
    'appearence'
  )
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
    logs: join(storageRoot, '.raven', 'logs')
  })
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
  const python =
    process.env.RAVEN_PYTHON ??
    (app.isPackaged
      ? process.platform === 'win32'
        ? 'python.exe'
        : 'python3'
      : join(
          projectRoot,
          'venv',
          ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python'])
        ))
  statusHistory.recordStartup(backend.status)
  backend.start(
    python,
    ravenHome,
    join(app.isPackaged ? dirname(app.getPath('exe')) : projectRoot, '.raven', 'logs')
  )
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')
  if (process.platform === 'darwin') app.dock?.setIcon(icon)

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  nativeTheme.on('updated', updateWindowTheme)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

let shutdownStarted = false
let shutdownComplete = false
app.on('before-quit', (event) => {
  if (shutdownComplete) return
  event.preventDefault()
  if (shutdownStarted) return
  shutdownStarted = true
  void (async () => {
    try {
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
