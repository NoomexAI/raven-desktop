import { app, shell, BrowserWindow, nativeTheme } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'node:url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../build/icon.png?asset'
import { RavenProcess } from './backend/process'
import { registerBackendIpc } from './backend/ipc'
import { backendChannels } from '../shared/backend'
import { configureDevelopmentPaths } from './development-paths'

const projectRoot = join(app.getAppPath(), '..')
if (!app.isPackaged) configureDevelopmentPaths(projectRoot)

const windowInitialWidth = 1280
const windowInitialHeight = 800
const titleBarHeight = 36
const rendererFile = join(__dirname, '../renderer/index.html')
const developmentUrl = is.dev ? process.env.ELECTRON_RENDERER_URL : undefined
const backend = new RavenProcess((status) => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(backendChannels.statusChanged, status)
  }
})
const windowColors = {
  light: { background: '#ffffff', titleBar: '#f7f7f7', text: '#121212' },
  dark: { background: '#1a1a1a', titleBar: '#222222', text: '#ededed' }
}

function getWindowTheme(): {
  backgroundColor: string
  titleBarOverlay: { color: string; symbolColor: string; height: number }
} {
  const colors = nativeTheme.shouldUseDarkColors ? windowColors.dark : windowColors.light
  return {
    backgroundColor: colors.background,
    titleBarOverlay: {
      color: colors.titleBar,
      symbolColor: colors.text,
      height: titleBarHeight
    }
  }
}

function createWindow(): void {
  const { backgroundColor, titleBarOverlay } = getWindowTheme()
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: windowInitialWidth,
    height: windowInitialHeight,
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

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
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
  registerBackendIpc(
    backend,
    developmentUrl ? new URL(developmentUrl).href : pathToFileURL(rendererFile).href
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
  backend.start(
    python,
    app.isPackaged
      ? join(app.getPath('userData'), 'raven-home')
      : join(projectRoot, 'raven-dev-home')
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

  nativeTheme.on('updated', () => {
    const { backgroundColor, titleBarOverlay } = getWindowTheme()
    for (const window of BrowserWindow.getAllWindows()) {
      window.setBackgroundColor(backgroundColor)
      if (process.platform !== 'darwin') window.setTitleBarOverlay(titleBarOverlay)
    }
  })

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
  void backend.stop().finally(() => {
    shutdownComplete = true
    app.quit()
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
