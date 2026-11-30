import { useState } from 'react'
import { captureEditTarget, restoreEditTarget, type EditTarget } from './edit-menu-target'
import { TitleBarMenu } from './TitleBarMenu'

export function EditMenu({ openSettings }: { openSettings: () => void }): React.JSX.Element {
  const [target, setTarget] = useState<EditTarget>()
  const field = target && 'field' in target ? target.field : undefined
  const range = target && 'range' in target ? target : undefined
  const writable = Boolean(field && !field.readOnly && !field.matches(':disabled'))
  const canCopy = Boolean(
    target &&
    ('range' in target || (target.start !== target.end && target.field.type !== 'password'))
  )

  async function edit(command: 'cut' | 'copy' | 'paste'): Promise<void> {
    if (!target || (command !== 'copy' && !writable) || !restoreEditTarget(target)) return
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

  function selectAll(): void {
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
          { label: 'Cut', disabled: !writable || !canCopy, run: () => void edit('cut') },
          { label: 'Copy', disabled: !canCopy, run: () => void edit('copy') },
          { label: 'Paste', disabled: !writable, run: () => void edit('paste') }
        ],
        [{ label: 'Select All', disabled: !field && !range?.scope, run: selectAll }],
        [
          {
            label: 'Settings…',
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
