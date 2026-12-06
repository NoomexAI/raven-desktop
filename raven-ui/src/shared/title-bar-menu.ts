import type { KeyboardShortcut } from './keyboard-shortcuts'

export const titleBarMenus = ['File', 'Edit', 'View', 'Help'] as const
export type TitleBarMenuName = (typeof titleBarMenus)[number]

export type NativeMenuItem = {
  label: string
  shortcut?: KeyboardShortcut
  macRole?: 'togglefullscreen'
  disabled?: boolean
  checked?: boolean
}

export const nativeMenuChannels = {
  update: 'desktop:update-native-menu',
  selected: 'desktop:native-menu-selected'
} as const

export interface NativeMenuApi {
  updateNativeMenu(menu: TitleBarMenuName, groups: NativeMenuItem[][]): Promise<void>
  onNativeMenuSelected(
    listener: (selection: { menu: TitleBarMenuName; index: number }) => void
  ): () => void
}
