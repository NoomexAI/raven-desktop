import type { BrowserWindow } from 'electron'
import { keyboardShortcutChannel, matchKeyboardShortcut } from '../shared/keyboard-shortcuts'

export function registerWindowShortcuts(window: BrowserWindow, bootstrapUrl: string): void {
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isComposing) return
    const shortcut = matchKeyboardShortcut(input, process.platform === 'darwin')
    // Status History keeps its application-menu accelerator, including from Quick Access.
    if (!shortcut || shortcut === 'statusHistory') return
    event.preventDefault()
    if (shortcut === 'copy' && window.webContents.getURL() === bootstrapUrl) {
      if (!input.isAutoRepeat) window.webContents.copy()
      return
    }
    if (!input.isAutoRepeat || shortcut === 'zoomIn' || shortcut === 'zoomOut') {
      window.webContents.send(keyboardShortcutChannel, shortcut)
    }
  })
}
