import { ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron'
import { windowViewChannels } from '../shared/window-view'

const zoomFactors = [0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5]
const zoomTolerance = 0.001

export function configureWindowView(window: BrowserWindow): void {
  window.webContents.setZoomMode('isolated')
  window.on('enter-full-screen', () => {
    window.webContents.send(windowViewChannels.fullScreenChanged, true)
  })
  window.on('leave-full-screen', () => {
    window.webContents.send(windowViewChannels.fullScreenChanged, false)
  })
}

export function registerWindowView(getWindow: (event: IpcMainInvokeEvent) => BrowserWindow): void {
  ipcMain.handle(windowViewChannels.fullScreen, (event) => getWindow(event).isFullScreen())
  ipcMain.handle(windowViewChannels.change, (event, action: unknown) => {
    const window = getWindow(event)
    const contents = window.webContents
    const factor = contents.getZoomFactor()
    switch (action) {
      case 'zoom-in': {
        const next = zoomFactors.find((step) => step > factor + zoomTolerance)
        if (next !== undefined) contents.setZoomFactor(next)
        break
      }
      case 'zoom-reset':
        contents.setZoomFactor(1)
        break
      case 'zoom-out': {
        const next = zoomFactors.findLast((step) => step < factor - zoomTolerance)
        if (next !== undefined) contents.setZoomFactor(next)
        break
      }
      case 'toggle-full-screen':
        window.setFullScreen(!window.isFullScreen())
        break
      default:
        throw new Error('Unknown window view action.')
    }
  })
}
