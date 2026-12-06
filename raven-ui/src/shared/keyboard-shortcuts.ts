export const keyboardShortcutChannel = 'desktop:keyboard-shortcut'

type Binding = { key: string; shift?: boolean; alt?: boolean; controlOnly?: boolean }

const bindings = {
  newConversation: { key: 'n' },
  newKnowledge: { key: 'n', shift: true },
  find: { key: 'f' },
  nextTab: { key: 'Tab', controlOnly: true },
  previousTab: { key: 'Tab', controlOnly: true, shift: true },
  closeTab: { key: 'w' },
  closeWindow: { key: 'w', shift: true },
  settings: { key: '/' },
  zoomIn: { key: '=' },
  zoomOut: { key: '-' },
  zoomReset: { key: '0' },
  cut: { key: 'x' },
  copy: { key: 'c' },
  paste: { key: 'v' },
  selectAll: { key: 'a' },
  leftPanel: { key: 'b' },
  agentPanel: { key: 'b', alt: true },
  statusHistory: { key: 'j' }
} satisfies Record<string, Binding>

export type KeyboardShortcut = keyof typeof bindings

const shortcuts = Object.entries(bindings) as [KeyboardShortcut, Binding][]

export function isKeyboardShortcut(value: unknown): value is KeyboardShortcut {
  return typeof value === 'string' && Object.hasOwn(bindings, value)
}

export function keyboardShortcutAccelerator(shortcut: KeyboardShortcut): string {
  const { key, shift, alt, controlOnly }: Binding = bindings[shortcut]
  return [
    controlOnly ? 'Control' : 'CommandOrControl',
    ...(alt ? ['Alt'] : []),
    ...(shift ? ['Shift'] : []),
    key.length === 1 ? key.toUpperCase() : key
  ].join('+')
}

export function matchKeyboardShortcut(
  input: {
    key: string
    code: string
    control: boolean
    meta: boolean
    shift: boolean
    alt: boolean
  },
  mac: boolean
): KeyboardShortcut | undefined {
  if (input.control === input.meta) return
  const key = input.key.toLowerCase()
  return shortcuts.find(([shortcut, binding]) => {
    const useMeta = mac && !binding.controlOnly
    if (input.meta !== useMeta || input.alt !== Boolean(binding.alt)) return false
    if (shortcut === 'zoomIn' && key === '+') return true
    // Some keyboard layouts require Shift to type a slash.
    if (binding.key === '/') return key === '/'
    // On macOS, Option can turn the key value into a different character.
    const keyMatches =
      key === binding.key.toLowerCase() ||
      (mac && binding.alt && input.code === 'Key' + binding.key.toUpperCase())
    return keyMatches && input.shift === Boolean(binding.shift)
  })?.[0]
}

export function keyboardShortcutLabel(
  shortcut: KeyboardShortcut,
  mac: boolean,
  accessible = false
): string {
  const binding: Binding = bindings[shortcut]
  const modifier =
    mac && !binding.controlOnly ? (accessible ? 'Meta' : 'Cmd') : accessible ? 'Control' : 'Ctrl'
  return [
    modifier,
    ...(binding.alt ? [mac && !accessible ? 'Option' : 'Alt'] : []),
    ...(binding.shift ? ['Shift'] : []),
    binding.key.length === 1 ? binding.key.toUpperCase() : binding.key
  ].join('+')
}
