import { useState } from 'react'
import { keyboardShortcutLabel, type KeyboardShortcut } from '../../../shared/keyboard-shortcuts'
import { ResourceCreationDialog } from '../components/ResourceCreationDialog'
import { UiIcon } from '../components/UiIcon'
import '../components/search-field.css'
import './keyboard-shortcuts-dialog.css'

const actionLabels: Record<KeyboardShortcut, string> = {
  newConversation: 'New conversation',
  newKnowledge: 'New knowledge',
  find: 'Find in the current view',
  nextTab: 'Next workspace tab',
  previousTab: 'Previous workspace tab',
  closeTab: 'Close active tab',
  closeWindow: 'Close window',
  settings: 'Open Settings',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomReset: 'Reset zoom',
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  selectAll: 'Select all',
  leftPanel: 'Toggle the left panel',
  agentPanel: 'Toggle the Agent panel',
  statusHistory: 'Toggle Status History'
}

export function KeyboardShortcutsDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [query, setQuery] = useState('')
  const mac = navigator.platform.startsWith('Mac')
  const terms = query
    .trim()
    .toLowerCase()
    .replace(/\s*\+\s*/g, '+')
    .split(/\s+/)
  const shortcuts = [
    { action: 'Focus the command palette', keys: mac ? 'Cmd+P' : 'Ctrl+P' },
    ...(Object.keys(actionLabels) as KeyboardShortcut[]).map((shortcut) => ({
      action: actionLabels[shortcut],
      keys: keyboardShortcutLabel(shortcut, mac)
    })),
    { action: 'Send an agent message', keys: 'Enter' },
    { action: 'Insert a new line in the agent message', keys: 'Shift+Enter' }
  ].filter(({ action, keys }) => {
    return terms.every((term) => {
      const keyTerm = term.replace(/\bcommand\b/g, 'cmd').replace(/\bcontrol\b/g, 'ctrl')
      return action.toLowerCase().includes(term) || keys.toLowerCase().includes(keyTerm)
    })
  })

  return (
    <ResourceCreationDialog title="Keyboard Shortcuts" creating={false} onClose={onClose}>
      <div className="shortcut-dialog">
        <div className="search-field">
          <UiIcon name="search" size={16} />
          <input
            type="search"
            aria-label="Search keyboard shortcuts"
            placeholder="Search by action or key"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="shortcut-dialog__results">
          {shortcuts.length ? (
            <dl>
              {shortcuts.map(({ action, keys }) => (
                <div className="shortcut-dialog__row" key={action}>
                  <dt>{action}</dt>
                  <dd>
                    <kbd>{keys}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p role="status">No matching shortcuts.</p>
          )}
        </div>
        <div className="resource-panel__form resource-panel__form-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </ResourceCreationDialog>
  )
}
