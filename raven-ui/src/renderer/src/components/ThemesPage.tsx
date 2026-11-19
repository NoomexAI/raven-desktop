import { useEffect, useState } from 'react'
import {
  appearanceModes,
  appearanceThemes,
  blendTheme,
  builtInThemes,
  defaultAppearance,
  type Appearance
} from '../../../shared/appearance'
import { errorMessage } from '../backend/errorMessage'
import { ModelSelect } from './ModelSelect'
import { ThemeEditor } from './ThemeEditor'
import { ThemePreview } from './ThemePreview'
import './themes-page.css'

const modeLabels: Record<Appearance['mode'], string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark'
}

const modeOptions = appearanceModes.map((value) => ({ value, label: modeLabels[value] }))
const builtInPreviews = builtInThemes.map((id) => ({ id, ...appearanceThemes[id], custom: false }))

export function ThemesPage({ manageThemes = true }: { manageThemes?: boolean }): React.JSX.Element {
  const [settings, setSettings] = useState<Appearance>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let useSnapshot = true
    const unsubscribe = window.api.onAppearanceChanged((value) => {
      useSnapshot = false
      setSettings(value)
    })
    void window.api.getAppearance().then(
      (value) => {
        if (useSnapshot) setSettings(value)
      },
      (failure) => {
        if (useSnapshot) setError(errorMessage(failure))
      }
    )
    return () => {
      useSnapshot = false
      unsubscribe()
    }
  }, [])

  async function save(action: () => Promise<Appearance>): Promise<boolean> {
    setSaving(true)
    setError('')
    try {
      await action()
      return true
    } catch (failure) {
      setError(errorMessage(failure))
      return false
    } finally {
      setSaving(false)
    }
  }

  const customThemes = settings?.customThemes ?? []
  const weight = settings?.weight ?? defaultAppearance.weight
  const themes = [...builtInPreviews, ...customThemes.map((theme) => ({ ...theme, custom: true }))]

  return (
    <div className="themes-page">
      <fieldset className="themes-page__mode" disabled={!settings || saving}>
        <ModelSelect
          label="Theme Mode"
          value={settings?.mode ?? ''}
          options={modeOptions}
          placeholder="Loading…"
          onChange={(mode) => {
            if (settings && mode)
              void save(() => window.api.setAppearance({ theme: settings.theme, mode }))
          }}
        />
      </fieldset>
      <label className="themes-page__weight">
        <span>Theme weight</span>
        <input
          type="range"
          min={0}
          max={100}
          value={weight}
          style={{ '--theme-weight': `${weight}%` } as React.CSSProperties}
          aria-valuetext={`${weight}%`}
          disabled={!settings || saving}
          onChange={(event) => {
            if (!settings) return
            const nextWeight = Number(event.currentTarget.value)
            setError('')
            setSettings({ ...settings, weight: nextWeight })
            void window.api.setThemeWeight(nextWeight).catch((failure) => {
              setError(errorMessage(failure))
              void window.api.getAppearance().then(setSettings, () => undefined)
            })
          }}
        />
        <span aria-hidden="true">{weight}%</span>
      </label>
      <fieldset disabled={!settings || saving}>
        <legend>Color theme</legend>
        <div className="themes-page__palettes">
          {themes.map((theme) => (
            <div className="themes-page__tile" key={theme.id}>
              <label>
                <input
                  type="radio"
                  name="appearance-theme"
                  checked={settings?.theme === theme.id}
                  onChange={() =>
                    settings &&
                    void save(() =>
                      window.api.setAppearance({ mode: settings.mode, theme: theme.id })
                    )
                  }
                />
                <ThemePreview palette={blendTheme(theme, weight)} />
                <span>{theme.label}</span>
              </label>
              {manageThemes && theme.custom && (
                <button
                  className="themes-page__delete"
                  type="button"
                  aria-label={`Delete ${theme.label} theme`}
                  data-tooltip={`Delete ${theme.label} theme`}
                  onClick={() => void save(() => window.api.deleteTheme(theme.id))}
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M2.5 4.5h11M6 4.5V2.8h4v1.7M4 4.5l.6 8.7h6.8l.6-8.7M6.5 7v3.8M9.5 7v3.8" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
      </fieldset>
      {manageThemes && (
        <ThemeEditor
          customThemes={customThemes}
          disabled={!settings || saving}
          onCreate={(draft, overwriteId) => save(() => window.api.createTheme(draft, overwriteId))}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
