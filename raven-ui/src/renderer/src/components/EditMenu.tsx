import { useEffect, useState } from 'react'
import {
  captureEditTarget,
  isEditMenuTarget,
  restoreEditTarget,
  type EditTarget
} from './edit-menu-target'
import { TitleBarMenu } from './TitleBarMenu'

export function EditMenu({ openSettings }: { openSettings: () => void }): React.JSX.Element {
  const [target, setTarget] = useState<EditTarget>()
  useEffect(() => {
    if (!navigator.platform.startsWith('Mac')) return
    const update = (): void => setTarget(captureEditTarget(document.activeElement))
    const afterBlur = (): void => queueMicrotask(update)
    const events = ['focusin', 'selectionchange', 'input']
    for (const event of events) document.addEventListener(event, update, true)
    document.addEventListener('focusout', afterBlur)
    update()
    return () => {
      for (const event of events) document.removeEventListener(event, update, true)
      document.removeEventListener('focusout', afterBlur)
    }
  }, [])
  const field = target && 'field' in target ? target.field : undefined
  const range = target && 'range' in target ? target : undefined
  const writable = Boolean(field && !field.readOnly && !field.matches(':disabled'))
  const canCopy = Boolean(
    target &&
    ('range' in target || (target.start !== target.end && target.field.type !== 'password'))
  )

  function shortcutTarget(): EditTarget | undefined {
    const focused = document.activeElement
    return isEditMenuTarget(focused) && focused?.closest(':popover-open')
      ? target
      : captureEditTarget(focused)
  }

  async function edit(
    command: 'cut' | 'copy' | 'paste',
    target: EditTarget | undefined
  ): Promise<void> {
    if (!target) return
    const field = 'field' in target ? target.field : undefined
    if (command !== 'copy' && (!field || field.readOnly || field.matches(':disabled'))) return
    if (field?.type === 'password' && command !== 'paste') return
    if (!restoreEditTarget(target)) return
    const draft = field?.value
    const selectionUnchanged = (): boolean =>
      'field' in target &&
      document.activeElement === target.field &&
      !target.field.readOnly &&
      !target.field.matches(':disabled') &&
      target.field.value === draft &&
      target.field.selectionStart === target.start &&
      target.field.selectionEnd === target.end
    try {
      if (command === 'paste') {
        const text = await window.api.readClipboardText()
        if (text && selectionUnchanged()) document.execCommand('insertText', false, text)
        return
      }
      const text =
        'field' in target
          ? target.field.value.slice(target.start, target.end)
          : (window.getSelection()?.toString() ?? '')
      if (!text) return
      await window.api.writeClipboardText(text)
      if (command === 'cut' && selectionUnchanged()) document.execCommand('delete')
    } catch (error) {
      console.error(`Could not ${command} text.`, error)
    }
  }

  function selectAll(target: EditTarget | undefined): void {
    if (!target || !restoreEditTarget(target)) return
    if ('field' in target) target.field.select()
    else if (target.scope?.isConnected) window.getSelection()?.selectAllChildren(target.scope)
  }

  return (
    <TitleBarMenu
      label="Edit"
      prepare={(focused) => setTarget(captureEditTarget(focused))}
      groups={[
        [
          {
            label: 'Cut',
            shortcut: 'cut',
            disabled: !writable || !canCopy,
            run: () => void edit('cut', target),
            runShortcut: () => void edit('cut', shortcutTarget())
          },
          {
            label: 'Copy',
            shortcut: 'copy',
            disabled: !canCopy,
            run: () => void edit('copy', target),
            runShortcut: () => void edit('copy', shortcutTarget())
          },
          {
            label: 'Paste',
            shortcut: 'paste',
            disabled: !writable,
            run: () => void edit('paste', target),
            runShortcut: () => void edit('paste', shortcutTarget())
          }
        ],
        [
          {
            label: 'Select All',
            shortcut: 'selectAll',
            disabled: !field && !range?.scope,
            run: () => selectAll(target),
            runShortcut: () => selectAll(shortcutTarget())
          }
        ],
        [
          {
            label: 'Settings…',
            shortcut: 'settings',
            run: () => {
              if (field === document.activeElement) field?.blur()
              openSettings()
            }
          }
        ]
      ]}
    />
  )
}
