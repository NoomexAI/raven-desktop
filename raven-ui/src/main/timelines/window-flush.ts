import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { randomUUID } from 'node:crypto'
import { generalChannels } from '../../shared/general'

const flushTimeoutMs = 15000

export function createTimelineWindowFlusher(): {
  flush: (window: BrowserWindow) => Promise<void>
  dispose: () => void
} {
  const pending = new Map<
    string,
    {
      window: BrowserWindow
      finish: (error?: string) => void
    }
  >()
  function complete(event: IpcMainEvent, token: unknown, error: unknown): void {
    if (typeof token !== 'string') return
    const request = pending.get(token)
    if (
      !request ||
      event.sender !== request.window.webContents ||
      event.senderFrame !== event.sender.mainFrame
    )
      return
    request.finish(typeof error === 'string' ? error : undefined)
  }
  ipcMain.on(generalChannels.timelinesFlushed, complete)
  return {
    flush(window) {
      if (
        window.isDestroyed() ||
        window.webContents.isDestroyed() ||
        window.webContents.isLoadingMainFrame()
      )
        return Promise.resolve()
      return new Promise((resolve, reject) => {
        const token = randomUUID()
        const content = window.webContents
        const destroyed = (): void => finish()
        const timer = setTimeout(
          () => finish('The window did not finish saving its timelines.'),
          flushTimeoutMs
        )
        function finish(error?: string): void {
          if (!pending.delete(token)) return
          clearTimeout(timer)
          content.removeListener('destroyed', destroyed)
          if (error) reject(new Error(error))
          else resolve()
        }
        pending.set(token, { window, finish })
        content.once('destroyed', destroyed)
        try {
          content.send(generalChannels.flushTimelines, token)
        } catch (error) {
          finish(error instanceof Error ? error.message : String(error))
        }
      })
    },
    dispose() {
      ipcMain.removeListener(generalChannels.timelinesFlushed, complete)
      for (const request of pending.values()) request.finish('Timeline saving was interrupted.')
    }
  }
}
