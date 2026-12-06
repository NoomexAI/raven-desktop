import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions
} from 'electron'
import { backendChannels } from '../shared/backend'
import {
  isKeyboardShortcut,
  keyboardShortcutAccelerator,
  type KeyboardShortcut
} from '../shared/keyboard-shortcuts'
import {
  nativeMenuChannels,
  titleBarMenus,
  type NativeMenuItem,
  type TitleBarMenuName
} from '../shared/title-bar-menu'

const focusedWindowRoles: Partial<Record<KeyboardShortcut, MenuItemConstructorOptions['role']>> = {
  closeTab: 'close',
  cut: 'cut',
  copy: 'copy',
  paste: 'paste',
  selectAll: 'selectAll',
  zoomIn: 'zoomIn',
  zoomOut: 'zoomOut',
  zoomReset: 'resetZoom'
}

const startupMenus: Partial<Record<TitleBarMenuName, NativeMenuItem[][]>> = {
  File: [[{ label: 'Close Window', shortcut: 'closeTab' }]],
  Edit: [
    [
      { label: 'Cut', shortcut: 'cut' },
      { label: 'Copy', shortcut: 'copy' },
      { label: 'Paste', shortcut: 'paste' },
      { label: 'Select All', shortcut: 'selectAll' }
    ]
  ]
}

function isMenuItem(value: unknown): value is NativeMenuItem {
  if (!value || typeof value !== 'object') return false
  const { label, shortcut, macRole, disabled, checked } = value as Record<string, unknown>
  return (
    typeof label === 'string' &&
    (shortcut === undefined || isKeyboardShortcut(shortcut)) &&
    (macRole === undefined || macRole === 'togglefullscreen') &&
    (disabled === undefined || typeof disabled === 'boolean') &&
    (checked === undefined || typeof checked === 'boolean')
  )
}

function menuLayout(groups: NativeMenuItem[][]): string {
  return JSON.stringify(
    groups.map((group) =>
      group.map(({ label, shortcut, macRole, checked }) => [
        label,
        shortcut,
        macRole,
        checked !== undefined
      ])
    )
  )
}

export function registerMacApplicationMenu(
  getMainWindow: () => BrowserWindow | undefined,
  requireMainWindow: (event: IpcMainInvokeEvent) => BrowserWindow,
  workspaceUrl: string
): void {
  const menus = new Map<TitleBarMenuName, NativeMenuItem[][]>()
  let workspaceId: number | undefined
  let usingFocusedWindowRoles = true

  function workspace(): BrowserWindow | undefined {
    const window = getMainWindow()
    if (window?.id === workspaceId && window?.webContents.getURL() === workspaceUrl) return window
    return undefined
  }

  function focusWorkspace(channel: string): void {
    const window = workspace()
    if (!window) return
    window.focus()
    window.webContents.send(channel)
  }

  function menuId(menu: TitleBarMenuName, index: number): string {
    return `${menu}:${index}`
  }

  function rebuild(): void {
    const window = workspace()
    const focused = BrowserWindow.getFocusedWindow()
    usingFocusedWindowRoles = !window || (!!focused && focused !== window)
    const template: MenuItemConstructorOptions[] = [{ role: 'appMenu' }]

    for (const label of titleBarMenus) {
      const groups = menus.get(label) ?? startupMenus[label] ?? []
      const submenu: MenuItemConstructorOptions[] = []
      let index = 0
      for (const group of groups) {
        if (!group.length) continue
        if (submenu.length) submenu.push({ type: 'separator' })
        for (const item of group) {
          const itemIndex = index++
          const id = menuId(label, itemIndex)
          const accelerator = item.shortcut
            ? keyboardShortcutAccelerator(item.shortcut)
            : item.macRole && 'Control+Command+F'
          const role =
            usingFocusedWindowRoles &&
            (item.macRole ?? (item.shortcut && focusedWindowRoles[item.shortcut]))
          if (role) {
            // The companion and setup windows use the platform's normal edit actions.
            submenu.push({ id, label: item.label, role, accelerator })
            continue
          }
          submenu.push({
            id,
            label: item.label,
            type: item.checked === undefined ? 'normal' : 'checkbox',
            checked: item.checked,
            enabled: !item.disabled,
            accelerator,
            click: (menuItem, focusedWindow, event) => {
              const activeWindow = workspace()
              const current = menus.get(label)?.flat()[itemIndex]
              if (!activeWindow || !current) return
              if (current.checked !== undefined) menuItem.checked = current.checked
              if (current.disabled) return
              if (current.shortcut === 'statusHistory') {
                focusWorkspace(backendChannels.toggleStatusHistory)
                return
              }
              const target = focusedWindow ?? BrowserWindow.getFocusedWindow()
              if (target && target !== activeWindow) {
                if (event?.triggeredByAccelerator) return
                activeWindow.focus()
              }
              activeWindow.webContents.send(nativeMenuChannels.selected, {
                menu: label,
                index: itemIndex
              })
            }
          })
        }
      }
      if (label === 'View') {
        submenu.push(
          {
            label: 'Focus Command Palette',
            accelerator: 'CommandOrControl+P',
            visible: false,
            acceleratorWorksWhenHidden: true,
            click: () => focusWorkspace(backendChannels.focusCommandPalette)
          },
          { role: 'minimize', visible: false, acceleratorWorksWhenHidden: true }
        )
      }
      template.push({ label, ...(label === 'Help' ? { role: 'help' } : {}), submenu })
    }
    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
  }

  ipcMain.handle(nativeMenuChannels.update, (event, name: unknown, groups: unknown) => {
    const window = requireMainWindow(event)
    const label = titleBarMenus.find((menu) => menu === name)
    if (
      !label ||
      !Array.isArray(groups) ||
      !groups.every((group) => Array.isArray(group) && group.every(isMenuItem))
    ) {
      throw new Error('Invalid title bar menu.')
    }
    if (workspaceId !== window.id) {
      workspaceId = window.id
      menus.clear()
    }
    const previous = menus.get(label)
    menus.set(label, groups)
    if (!previous || menuLayout(previous) !== menuLayout(groups)) {
      rebuild()
      return
    }
    const menu = Menu.getApplicationMenu()
    groups.flat().forEach((item, index) => {
      const entry = menu?.getMenuItemById(menuId(label, index))
      if (!entry || entry.role) return
      entry.enabled = !item.disabled
      if (item.checked !== undefined) entry.checked = item.checked
    })
  })

  app.on('browser-window-focus', (_event, focused) => {
    if ((focused !== workspace()) !== usingFocusedWindowRoles) rebuild()
  })
  app.on('window-all-closed', () => {
    workspaceId = undefined
    menus.clear()
    rebuild()
  })
  rebuild()
}
