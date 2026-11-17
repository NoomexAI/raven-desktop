export const appearanceModes = ['system', 'light', 'dark'] as const

export const appearanceThemes = {
  raven: {
    label: 'Raven',
    light: {
      background: '#ffffff',
      'background-soft': '#f7f7f7',
      navigation: '#f7f7f7',
      panel: '#fbfbfb',
      'resize-handle': '#e4e4e4',
      'resize-highlight': '#2563eb',
      border: '#d5d5d5',
      text: '#121212'
    },
    dark: {
      background: '#1a1a1a',
      'background-soft': '#222222',
      navigation: '#151515',
      panel: '#181818',
      'resize-handle': '#2c2c2c',
      'resize-highlight': '#60a5fa',
      border: '#333333',
      text: '#ededed'
    }
  },
  slate: {
    label: 'Slate',
    light: {
      background: '#f8faff',
      'background-soft': '#edf2fa',
      navigation: '#e7eef8',
      panel: '#f2f6fc',
      'resize-handle': '#d2ddeb',
      'resize-highlight': '#2959ad',
      border: '#c9d6e7',
      text: '#18273a'
    },
    dark: {
      background: '#141d2b',
      'background-soft': '#1c2838',
      navigation: '#101823',
      panel: '#172231',
      'resize-handle': '#293b52',
      'resize-highlight': '#8cb7ff',
      border: '#34465c',
      text: '#e4edf9'
    }
  },
  parchment: {
    label: 'Parchment',
    light: {
      background: '#fffaf2',
      'background-soft': '#f5eddf',
      navigation: '#efe4d4',
      panel: '#faf3e7',
      'resize-handle': '#e4d6c0',
      'resize-highlight': '#98551e',
      border: '#deceb5',
      text: '#332719'
    },
    dark: {
      background: '#241d17',
      'background-soft': '#2e251d',
      navigation: '#1d1713',
      panel: '#281f19',
      'resize-handle': '#403328',
      'resize-highlight': '#e5ac70',
      border: '#4c3d30',
      text: '#f3e5d5'
    }
  },
  forest: {
    label: 'Forest',
    light: {
      background: '#f7faf5',
      'background-soft': '#edf3e9',
      navigation: '#e4eee0',
      panel: '#f0f6ed',
      'resize-handle': '#d3e0ce',
      'resize-highlight': '#2f6944',
      border: '#cbdcc6',
      text: '#203325'
    },
    dark: {
      background: '#17231b',
      'background-soft': '#1f2e24',
      navigation: '#121c15',
      panel: '#1a281e',
      'resize-handle': '#304637',
      'resize-highlight': '#8ed4a5',
      border: '#3c5142',
      text: '#e2eee4'
    }
  },
  iris: {
    label: 'Iris',
    light: {
      background: '#faf8fe',
      'background-soft': '#f1edf9',
      navigation: '#eae4f4',
      panel: '#f5f1fb',
      'resize-handle': '#dcd2ec',
      'resize-highlight': '#6745a3',
      border: '#d6c9e8',
      text: '#322641'
    },
    dark: {
      background: '#211a2d',
      'background-soft': '#2b223a',
      navigation: '#191421',
      panel: '#251e33',
      'resize-handle': '#3d3051',
      'resize-highlight': '#c5a9ff',
      border: '#4d3d60',
      text: '#ede5f7'
    }
  },
  rose: {
    label: 'Rose',
    light: {
      background: '#fff8fa',
      'background-soft': '#f8edf0',
      navigation: '#f2e3e8',
      panel: '#fcf1f4',
      'resize-handle': '#ead4dc',
      'resize-highlight': '#9a3e61',
      border: '#e5cbd5',
      text: '#3a2630'
    },
    dark: {
      background: '#291b23',
      'background-soft': '#35242d',
      navigation: '#20151b',
      panel: '#2e1e27',
      'resize-handle': '#48313d',
      'resize-highlight': '#f2a8c5',
      border: '#593c4a',
      text: '#f5e4eb'
    }
  },
  lagoon: {
    label: 'Lagoon',
    light: {
      background: '#efffff',
      'background-soft': '#c4f1eb',
      navigation: '#c4dafd',
      panel: '#c9f4ef',
      'resize-handle': '#79c7c2',
      'resize-highlight': '#1748b4',
      border: '#82c6c5',
      text: '#103039'
    },
    dark: {
      background: '#06313b',
      'background-soft': '#10294a',
      navigation: '#081630',
      panel: '#0b4751',
      'resize-handle': '#21727a',
      'resize-highlight': '#ffbd67',
      border: '#34777c',
      text: '#e3ffff'
    }
  },
  amber: {
    label: 'Amber',
    light: {
      background: '#fffdf7',
      'background-soft': '#f7dba0',
      navigation: '#e4ddd1',
      panel: '#f9edcf',
      'resize-handle': '#d8bd85',
      'resize-highlight': '#835010',
      border: '#d1b77e',
      text: '#322718'
    },
    dark: {
      background: '#221e18',
      'background-soft': '#43321e',
      navigation: '#292726',
      panel: '#33291d',
      'resize-handle': '#665033',
      'resize-highlight': '#f4c374',
      border: '#725838',
      text: '#fbefda'
    }
  },
  ember: {
    label: 'Ember',
    light: {
      background: '#fcfbfa',
      'background-soft': '#f9c9b9',
      navigation: '#ffc190',
      panel: '#ffe3d5',
      'resize-handle': '#e5a48c',
      'resize-highlight': '#a33022',
      border: '#d79b87',
      text: '#33201e'
    },
    dark: {
      background: '#1b191b',
      'background-soft': '#321f22',
      navigation: '#4c241d',
      panel: '#292226',
      'resize-handle': '#6b3b32',
      'resize-highlight': '#ff8f6d',
      border: '#74463c',
      text: '#fff0ea'
    }
  },
  midnight: {
    label: 'Midnight',
    light: {
      background: '#fafaff',
      'background-soft': '#d3d6ff',
      navigation: '#e2caf8',
      panel: '#e4e6ff',
      'resize-handle': '#b1b5ee',
      'resize-highlight': '#4d2cad',
      border: '#9c9ddb',
      text: '#211650'
    },
    dark: {
      background: '#0a0c22',
      'background-soft': '#1b1b49',
      navigation: '#22133d',
      panel: '#161735',
      'resize-handle': '#3e3876',
      'resize-highlight': '#bce987',
      border: '#51497c',
      text: '#f0eaff'
    }
  }
} as const

export type BuiltInTheme = keyof typeof appearanceThemes
export const builtInThemes = Object.keys(appearanceThemes) as BuiltInTheme[]
export const paletteTokens = Object.keys(
  appearanceThemes.raven.light
) as (keyof typeof appearanceThemes.raven.light)[]
export type PaletteToken = (typeof paletteTokens)[number]
export type ThemePalette = Record<PaletteToken, string>
export type ThemeDraft = { label: string; light: ThemePalette; dark: ThemePalette }
export type CustomTheme = ThemeDraft & { id: string }
export type AppearanceSelection = {
  mode: (typeof appearanceModes)[number]
  theme: string
}
export type Appearance = AppearanceSelection & { customThemes: CustomTheme[]; weight: number }

export const defaultAppearance: Appearance = {
  mode: 'system',
  theme: 'raven',
  customThemes: [],
  weight: 100
}

export function isThemeWeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}

export function blendTheme(theme: ThemeDraft, weight: number): ThemeDraft {
  if (weight === 100) return theme
  const amount = weight / 100
  function blendPalette(base: ThemePalette, selected: ThemePalette): ThemePalette {
    return Object.fromEntries(
      paletteTokens.map((token) => {
        const channels = [1, 3, 5].map((offset) => {
          const start = Number.parseInt(base[token].slice(offset, offset + 2), 16)
          const end = Number.parseInt(selected[token].slice(offset, offset + 2), 16)
          return Math.round(start + (end - start) * amount)
            .toString(16)
            .padStart(2, '0')
        })
        return [token, `#${channels.join('')}`]
      })
    ) as ThemePalette
  }
  return {
    label: theme.label,
    light: blendPalette(appearanceThemes.raven.light, theme.light),
    dark: blendPalette(appearanceThemes.raven.dark, theme.dark)
  }
}

export function findTheme(settings: Appearance, id: string): ThemeDraft | undefined {
  return Object.hasOwn(appearanceThemes, id)
    ? appearanceThemes[id as BuiltInTheme]
    : settings.customThemes.find((theme) => theme.id === id)
}

export function themeNameKey(label: string): string {
  return label.trim().normalize('NFC').toLowerCase()
}

export function isAppearanceSelection(value: unknown): value is AppearanceSelection {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'mode' in value &&
    'theme' in value &&
    appearanceModes.some((mode) => mode === value.mode) &&
    typeof value.theme === 'string'
  )
}

function isPalette(value: unknown): value is ThemePalette {
  return Boolean(
    value &&
    typeof value === 'object' &&
    paletteTokens.every((token) => {
      const color = (value as Partial<ThemePalette>)[token]
      return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    })
  )
}

export function isThemeDraft(value: unknown): value is ThemeDraft {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'label' in value &&
    'light' in value &&
    'dark' in value &&
    typeof value.label === 'string' &&
    value.label.trim().length > 0 &&
    value.label.trim().length <= 64 &&
    isPalette(value.light) &&
    isPalette(value.dark)
  )
}

export function isCustomTheme(value: unknown): value is CustomTheme {
  return (
    isThemeDraft(value) &&
    'id' in value &&
    typeof value.id === 'string' &&
    /^custom-[0-9a-f-]{36}$/i.test(value.id)
  )
}
