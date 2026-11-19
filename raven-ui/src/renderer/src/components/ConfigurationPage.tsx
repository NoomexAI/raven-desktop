import { useEffect, useId, useState } from 'react'
import {
  configurationLabel,
  configurationDescriptions,
  configurationBounds,
  validateConfiguration,
  runtimeGroups,
  systemGroups,
  type ConfigurationValues,
  type RuntimeSettings,
  type SystemSettingsSnapshot
} from '../../../shared/configuration'
import { errorMessage } from '../backend/errorMessage'
import { Tooltip } from './Tooltip'
import { Chevron } from './Chevron'
import './configuration-page.css'

function SettingsFields({
  values,
  groups,
  activeSystem,
  onChange
}: {
  values: ConfigurationValues
  groups: Record<string, string[]>
  activeSystem?: ConfigurationValues
  onChange: (name: string, value: ConfigurationValues[string]) => void
}): React.JSX.Element {
  const tooltipPrefix = useId()
  return (
    <>
      {Object.entries(groups).map(([title, names]) => (
        <section className="configuration-page__group" key={title}>
          <h3>{title}</h3>
          {names.map((name) => {
            const value = values[name]
            if (value === undefined) return null
            return (
              <Tooltip
                key={name}
                id={`${tooltipPrefix}-${name}`}
                text={configurationDescriptions[name]}
              >
                <label className="configuration-page__row" key={name}>
                  <span>{configurationLabel(name)}</span>
                  {typeof value === 'boolean' ? (
                    <input
                      type="checkbox"
                      aria-describedby={`${tooltipPrefix}-${name}`}
                      checked={value}
                      onChange={(event) => onChange(name, event.currentTarget.checked)}
                    />
                  ) : Array.isArray(value) ? (
                    <textarea
                      aria-describedby={`${tooltipPrefix}-${name}`}
                      rows={3}
                      value={value.join('\n')}
                      placeholder="One value per line"
                      onChange={(event) => onChange(name, event.currentTarget.value.split('\n'))}
                    />
                  ) : typeof value === 'number' ? (
                    <input
                      type="number"
                      aria-describedby={`${tooltipPrefix}-${name}`}
                      required
                      value={Number.isNaN(value) ? '' : value}
                      {...configurationBounds(name, values, activeSystem)}
                      ref={(input) => {
                        input?.setCustomValidity(
                          validateConfiguration(values, { field: [name] }, activeSystem) ?? ''
                        )
                      }}
                      onChange={(event) => onChange(name, event.currentTarget.valueAsNumber)}
                    />
                  ) : (
                    <span className="configuration-page__select">
                      <select
                        aria-describedby={`${tooltipPrefix}-${name}`}
                        value={value}
                        onChange={(event) => onChange(name, event.currentTarget.value)}
                      >
                        {['none', 'critical', 'error', 'warning', 'info', 'debug'].map((level) => (
                          <option key={level} value={level}>
                            {level === 'none' ? 'None' : level}
                          </option>
                        ))}
                      </select>
                      <Chevron size={14} />
                    </span>
                  )}
                </label>
              </Tooltip>
            )
          })}
        </section>
      ))}
    </>
  )
}

export function ConfigurationPage({ connected }: { connected: boolean }): React.JSX.Element {
  const [section, setSection] = useState<'runtime' | 'system'>('runtime')
  const [runtime, setRuntime] = useState<RuntimeSettings>()
  const [system, setSystem] = useState<SystemSettingsSnapshot>()
  const [draft, setDraft] = useState<ConfigurationValues>()
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!connected) return
    let current = true
    setDraft(undefined)
    setError('')
    const request =
      section === 'runtime'
        ? Promise.all([window.api.getRuntimeSettings(), window.api.getSystemSettings()]).then(
            ([runtimeSettings, systemSettings]) => {
              if (current) setSystem(systemSettings)
              return runtimeSettings
            }
          )
        : window.api.getSystemSettings()
    void request.then(
      (result) => {
        if (!current) return
        if ('saved' in result) {
          const settings = result as SystemSettingsSnapshot
          setSystem(settings)
          setDraft(settings.saved)
        } else {
          setRuntime(result as RuntimeSettings)
          setDraft(result as RuntimeSettings)
        }
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected, section, revision])

  async function save(reset = false): Promise<void> {
    if (!draft || busy) return
    if (!reset) {
      const validation = validateConfiguration(
        draft,
        section === 'runtime' ? runtimeGroups : systemGroups,
        system?.active
      )
      if (validation) {
        setError(validation)
        return
      }
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (section === 'runtime' && runtime) {
        const changes = changedValues(runtime, draft)
        const saved = reset
          ? await window.api.resetRuntimeSettings(runtime.revision)
          : await window.api.updateRuntimeSettings(changes, runtime.revision)
        setRuntime(saved)
        setDraft(saved)
        setNotice(reset ? 'Runtime defaults restored.' : 'Runtime settings applied and saved.')
      } else if (system) {
        const saved = await window.api.updateSystemSettings(
          changedValues(system.saved, draft),
          system.revision
        )
        setSystem(saved)
        setDraft(saved.saved)
        setNotice(
          saved.restart_required
            ? 'System settings saved. Restart required.'
            : 'System settings saved.'
        )
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const baseline = section === 'runtime' ? runtime : system?.saved
  const dirty = Boolean(baseline && draft && Object.keys(changedValues(baseline, draft)).length)

  return (
    <div className="configuration-page">
      <div className="configuration-page__tabs" role="group" aria-label="Configuration type">
        {(['runtime', 'system'] as const).map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={section === item}
            disabled={busy}
            onClick={() => {
              if (dirty && !window.confirm('Discard unsaved configuration changes?')) return
              setSection(item)
              setNotice('')
            }}
          >
            {item === 'runtime' ? 'Runtime settings' : 'System settings'}
          </button>
        ))}
      </div>
      <p>
        {section === 'runtime'
          ? 'Changes apply to subsequent operations and are saved automatically when you apply them.'
          : 'Changes take effect after restarting Raven. Time values use seconds and file sizes use bytes.'}
      </p>
      {section === 'system' && system?.restart_required && (
        <div className="configuration-page__restart">
          <span>Restart required</span>
          <button
            type="button"
            disabled={busy || dirty}
            onClick={() => {
              void window.api
                .restartApplication()
                .catch((failure) => setError(errorMessage(failure)))
            }}
          >
            Restart Raven
          </button>
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={!connected || busy}>
          {draft && (
            <SettingsFields
              values={draft}
              groups={section === 'runtime' ? runtimeGroups : systemGroups}
              activeSystem={system?.active}
              onChange={(name, value) => setDraft((current) => ({ ...current, [name]: value }))}
            />
          )}
          {!draft && connected && !error && <p role="status">Loading configuration…</p>}
          {!connected && <p>Connect to RAVEN to edit configuration.</p>}
          <div className="configuration-page__actions">
            <button
              type="button"
              disabled={busy || !connected}
              onClick={() => {
                if (dirty && !window.confirm('Discard unsaved configuration changes?')) return
                setRevision((value) => value + 1)
                setNotice('')
              }}
            >
              Reload
            </button>
            {section === 'runtime' && (
              <button
                type="button"
                disabled={!runtime || busy}
                onClick={() => {
                  if (window.confirm('Restore all runtime settings to their defaults?'))
                    void save(true)
                }}
              >
                Reset defaults
              </button>
            )}
            <button type="submit" disabled={!dirty || busy}>
              {busy ? 'Saving…' : section === 'runtime' ? 'Apply changes' : 'Save changes'}
            </button>
          </div>
        </fieldset>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error} Use Reload to retrieve the latest settings.</p>}
    </div>
  )
}

function changedValues(
  before: ConfigurationValues,
  after: ConfigurationValues
): ConfigurationValues {
  return Object.fromEntries(
    Object.entries(after)
      .filter(
        ([name, value]) =>
          name !== 'revision' &&
          name !== 'schema_version' &&
          JSON.stringify(value) !== JSON.stringify(before[name])
      )
      .map(([name, value]) => [
        name,
        Array.isArray(value) ? value.map((entry) => entry.trim()).filter(Boolean) : value
      ])
  )
}
