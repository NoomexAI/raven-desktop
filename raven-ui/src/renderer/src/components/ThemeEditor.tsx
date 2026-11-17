import { useRef, useState } from 'react'
import {
  appearanceThemes,
  builtInThemes,
  paletteTokens,
  themeNameKey,
  type BuiltInTheme,
  type CustomTheme,
  type PaletteToken,
  type ThemeDraft
} from '../../../shared/appearance'
import { ModelSelect } from './ModelSelect'
import { ThemePreview } from './ThemePreview'
import { ThemeColorPicker } from './ThemeColorPicker'

const baseOptions = builtInThemes.map((value) => ({ value, label: appearanceThemes[value].label }))
const paletteLabels: Record<PaletteToken, string> = {
  background: 'Workspace',
  'background-soft': 'Title and status bars',
  navigation: 'Navigation bar',
  panel: 'Side panels',
  'resize-handle': 'Resize handles',
  'resize-highlight': 'Accent',
  border: 'Borders',
  text: 'Text'
}

export function ThemeEditor({
  customThemes,
  disabled,
  onCreate
}: {
  customThemes: CustomTheme[]
  disabled: boolean
  onCreate: (draft: ThemeDraft, overwriteId?: string) => Promise<boolean>
}): React.JSX.Element {
  const [base, setBase] = useState<BuiltInTheme>('raven')
  const [label, setLabel] = useState('')
  const [palette, setPalette] = useState<Pick<ThemeDraft, 'light' | 'dark'>>(appearanceThemes.raven)
  const [mode, setMode] = useState<'light' | 'dark'>('light')
  const [overwrite, setOverwrite] = useState<CustomTheme>()
  const dialog = useRef<HTMLDialogElement>(null)

  async function save(overwriteId?: string): Promise<void> {
    if (await onCreate({ label, light: palette.light, dark: palette.dark }, overwriteId)) {
      setLabel('')
    }
  }

  return (
    <section className="theme-editor" aria-labelledby="theme-editor-title">
      <h3 id="theme-editor-title">Create theme</h3>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (disabled || !label.trim()) return
          const existing = customThemes.find(
            (theme) => themeNameKey(theme.label) === themeNameKey(label)
          )
          if (existing) {
            setOverwrite(existing)
            dialog.current?.showModal()
          } else {
            void save()
          }
        }}
      >
        <fieldset disabled={disabled}>
          <div className="theme-editor__fields">
            <label>
              Name
              <input
                value={label}
                onChange={(event) => setLabel(event.currentTarget.value)}
                maxLength={64}
                required
              />
            </label>
            <ModelSelect
              label="Start from"
              value={base}
              options={baseOptions}
              onChange={(value) => {
                setBase(value)
                setPalette(appearanceThemes[value])
              }}
            />
          </div>
          <div className="theme-editor__modes" role="group" aria-label="Palette variant">
            <button type="button" aria-pressed={mode === 'light'} onClick={() => setMode('light')}>
              Light
            </button>
            <button type="button" aria-pressed={mode === 'dark'} onClick={() => setMode('dark')}>
              Dark
            </button>
          </div>
          <div className="theme-editor__palette">
            <div className="theme-editor__colors">
              {paletteTokens.map((token) => (
                <div className="theme-editor__color-row" key={token}>
                  <span>{paletteLabels[token]}</span>
                  <ThemeColorPicker
                    key={mode}
                    label={paletteLabels[token]}
                    value={palette[mode][token]}
                    onChange={(value) =>
                      setPalette((current) => ({
                        ...current,
                        [mode]: { ...current[mode], [token]: value }
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <ThemePreview palette={palette} mode={mode} />
          </div>
          <button className="theme-editor__create" type="submit" disabled={!label.trim()}>
            Create theme
          </button>
        </fieldset>
      </form>
      <dialog ref={dialog} className="theme-editor__dialog" aria-labelledby="theme-overwrite-title">
        <h3 id="theme-overwrite-title">Overwrite theme?</h3>
        <p>Replace the colors in “{overwrite?.label}” with this palette?</p>
        <div className="theme-editor__dialog-actions">
          <button type="button" autoFocus onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const id = overwrite?.id
              dialog.current?.close()
              if (id) void save(id)
            }}
          >
            Overwrite
          </button>
        </div>
      </dialog>
    </section>
  )
}
