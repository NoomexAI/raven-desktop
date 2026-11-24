import { useState } from 'react'
import { useGeneralPreferences } from '../preferences/general-context'
import { ModelSelect } from './ModelSelect'
import { errorMessage } from '../backend/errorMessage'
import type { GeneralPreferences, StorageLocation } from '../../../shared/general'
import './general-page.css'

const folders: { key: StorageLocation; label: string; description: string }[] = [
  {
    key: 'home',
    label: 'Raven home',
    description: 'Profile libraries, conversations, and backend settings.'
  },
  { key: 'appearance', label: 'Appearance', description: 'Theme selections and custom themes.' },
  {
    key: 'logs',
    label: 'Logs',
    description: 'Log files appear here when logging is enabled in Configuration.'
  }
]

export function GeneralPage(): React.JSX.Element {
  const { preferences, initial, update } = useGeneralPreferences()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function change(patch: Partial<GeneralPreferences>): Promise<void> {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await update({ ...preferences, ...patch })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="general-page">
      <section aria-labelledby="general-startup">
        <h3 id="general-startup">Startup</h3>
        <div className="general-page__row">
          <div>
            <label id="startup-page-label">Starting page</label>
            <p>The panel shown when Raven opens.</p>
          </div>
          <div className="general-page__select" inert={saving}>
            <ModelSelect
              label="Starting page"
              value={preferences.startupPage}
              options={['Conversations', 'Tools', 'Library'].map((value) => ({
                value: value as GeneralPreferences['startupPage'],
                label: value
              }))}
              onChange={(startupPage) => void change({ startupPage })}
            />
          </div>
        </div>
        <label className="general-page__row">
          <span>
            <span>Reopen previous tabs</span>
            <small>
              Restore this profile’s conversation and tool tabs, including tool inputs and saved
              result references. Unsent messages and Viewer tabs are not restored.
            </small>
          </span>
          <input
            className="settings-switch"
            type="checkbox"
            role="switch"
            checked={preferences.restoreTabs}
            disabled={saving}
            onChange={(event) => void change({ restoreTabs: event.target.checked })}
          />
        </label>
      </section>
      <section aria-labelledby="general-conversations">
        <h3 id="general-conversations">Conversations &amp; library</h3>
        <label className="general-page__row">
          <span>
            <span>Confirm deletion</span>
            <small>Ask before deleting a conversation or a knowledge and its files.</small>
          </span>
          <input
            className="settings-switch"
            type="checkbox"
            role="switch"
            checked={preferences.confirmDeletion}
            disabled={saving}
            onChange={(event) => void change({ confirmDeletion: event.target.checked })}
          />
        </label>
      </section>
      <section aria-labelledby="general-storage">
        <h3 id="general-storage">Local storage</h3>
        {folders.map(({ key, label, description }) => (
          <div className="general-page__row" key={key}>
            <div>
              <span>{label}</span>
              <p>{description}</p>
              <code className="general-page__path">{initial?.paths[key] ?? 'Unavailable'}</code>
            </div>
            <button
              className="general-page__open"
              type="button"
              disabled={!initial}
              aria-label={`Open ${label} folder`}
              data-tooltip={`Open ${label} folder`}
              onClick={() => {
                setError('')
                void window.api
                  .openStorageFolder(key)
                  .catch((failure) => setError(errorMessage(failure)))
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                aria-hidden="true"
              >
                <path d="M2 5h6l2 2h8l-3 9H2zM2 7V4h6l2 2h6v1" />
              </svg>
            </button>
          </div>
        ))}
      </section>
      {error && (
        <p className="general-page__error" role="alert">
          {error}
        </p>
      )}
      {!initial && <p role="status">Restart Raven to load app preferences.</p>}
    </div>
  )
}
