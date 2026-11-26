import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  appearanceThemes,
  builtInThemes,
  defaultAppearance,
  findTheme,
  isAppearanceSelection,
  isCustomTheme,
  isThemeDraft,
  isThemeWeight,
  paletteTokens,
  themeNameKey,
  type ThemeDraft,
  type Appearance,
  type ThemePalette
} from '../shared/appearance'

const reservedNames = new Set(builtInThemes.map((id) => themeNameKey(appearanceThemes[id].label)))

function copyPalette(colors: ThemePalette): ThemePalette {
  return Object.fromEntries(paletteTokens.map((token) => [token, colors[token]])) as ThemePalette
}

export function createAppearancePreferences(publish: (settings: Appearance) => void): {
  load(filePath: string): void
  get(): Appearance
  restore(snapshot: Appearance): void
  importThemes(themes: ThemeDraft[], policy: 'skip' | 'rename' | 'replace'): Appearance
  setWeight(weight: unknown): Appearance
  set(value: unknown): Appearance
  toggleMode(currentlyDark: boolean): Appearance
  createTheme(value: unknown, overwriteId: unknown): Appearance
  deleteTheme(id: unknown): Appearance
} {
  let settings = defaultAppearance
  let path: string

  function save(next: Appearance): Appearance {
    const temporaryFile = `${path}.${randomUUID()}.tmp`
    mkdirSync(dirname(path), { recursive: true })
    try {
      writeFileSync(temporaryFile, JSON.stringify(next), 'utf8')
      renameSync(temporaryFile, path)
    } finally {
      rmSync(temporaryFile, { force: true })
    }
    settings = next
    publish(settings)
    return settings
  }

  return {
    load(filePath: string): void {
      path = filePath
      try {
        const saved: unknown = JSON.parse(readFileSync(path, 'utf8'))
        if (isAppearanceSelection(saved)) {
          const customThemes =
            'customThemes' in saved && Array.isArray(saved.customThemes)
              ? saved.customThemes
                  .filter(isCustomTheme)
                  .filter((theme) => !reservedNames.has(themeNameKey(theme.label)))
              : []
          const weight =
            'weight' in saved && isThemeWeight(saved.weight)
              ? saved.weight
              : defaultAppearance.weight
          settings = { mode: saved.mode, theme: saved.theme, customThemes, weight }
          if (!findTheme(settings, settings.theme)) settings.theme = defaultAppearance.theme
        }
      } catch {
        // An absent or unreadable preference file uses the defaults.
      }
      publish(settings)
    },
    get: (): Appearance => settings,
    restore(snapshot: Appearance): void {
      save(snapshot)
    },
    importThemes(themes: ThemeDraft[], policy: 'skip' | 'rename' | 'replace'): Appearance {
      const customThemes = [...settings.customThemes]
      for (const draft of themes) {
        if (!isThemeDraft(draft)) throw new Error('Invalid packed theme.')
        let label = draft.label.trim().normalize('NFC')
        const key = themeNameKey(label)
        const existing = customThemes.findIndex((theme) => themeNameKey(theme.label) === key)
        const reserved = reservedNames.has(key)
        if ((reserved || existing >= 0) && policy === 'skip') continue
        // Built-in themes are never replaced, even when replacing custom themes.
        if (reserved || (existing >= 0 && policy === 'rename')) {
          let suffix = 2
          do {
            label = `${draft.label.trim().slice(0, 52)} (${suffix++})`
          } while (
            reservedNames.has(themeNameKey(label)) ||
            customThemes.some((t) => themeNameKey(t.label) === themeNameKey(label))
          )
        }
        const replace = existing >= 0 && !reserved && policy === 'replace'
        const theme = {
          id: replace ? customThemes[existing].id : `custom-${randomUUID()}`,
          label,
          light: copyPalette(draft.light),
          dark: copyPalette(draft.dark)
        }
        if (replace) customThemes[existing] = theme
        else customThemes.push(theme)
      }
      return save({ ...settings, customThemes })
    },
    setWeight(weight: unknown): Appearance {
      if (!isThemeWeight(weight)) throw new Error('Choose a theme weight from 0% to 100%.')
      return weight === settings.weight ? settings : save({ ...settings, weight })
    },
    set(value: unknown): Appearance {
      if (!isAppearanceSelection(value) || !findTheme(settings, value.theme)) {
        throw new Error('Choose a valid appearance mode and color theme.')
      }
      return save({ ...settings, mode: value.mode, theme: value.theme })
    },
    toggleMode(currentlyDark: boolean): Appearance {
      return save({ ...settings, mode: currentlyDark ? 'light' : 'dark' })
    },
    createTheme(value: unknown, overwriteId: unknown): Appearance {
      if (!isThemeDraft(value))
        throw new Error('Enter a theme name and valid colors for both modes.')
      const name = themeNameKey(value.label)
      if (reservedNames.has(name))
        throw new Error('Choose a name other than a built-in theme name.')
      const existing = settings.customThemes.find((theme) => themeNameKey(theme.label) === name)
      if (existing?.id !== overwriteId) {
        throw new Error('The theme list changed. Review the theme name and try again.')
      }
      const theme = {
        id: existing?.id ?? `custom-${randomUUID()}`,
        label: value.label.trim().normalize('NFC'),
        light: copyPalette(value.light),
        dark: copyPalette(value.dark)
      }
      const customThemes = existing
        ? settings.customThemes.map((entry) => (entry.id === existing.id ? theme : entry))
        : [...settings.customThemes, theme]
      return save({ ...settings, customThemes })
    },
    deleteTheme(id: unknown): Appearance {
      if (!settings.customThemes.some((theme) => theme.id === id)) {
        throw new Error('Choose a custom theme to delete.')
      }
      return save({
        ...settings,
        theme: settings.theme === id ? defaultAppearance.theme : settings.theme,
        customThemes: settings.customThemes.filter((theme) => theme.id !== id)
      })
    }
  }
}
