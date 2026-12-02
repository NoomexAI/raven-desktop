import { useEffect, useEffectEvent } from 'react'
import type { KeyboardShortcut } from '../../../shared/keyboard-shortcuts'

export function useKeyboardShortcuts(handler: (shortcut: KeyboardShortcut) => void): void {
  const run = useEffectEvent(handler)
  useEffect(() => window.api.onKeyboardShortcut((shortcut) => run(shortcut)), [])
}
