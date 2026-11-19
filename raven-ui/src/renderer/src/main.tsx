import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QuickAccess } from './components/QuickAccess'
import { Tooltips } from './components/Tooltip'
import {
  appearanceThemes,
  blendTheme,
  findTheme,
  paletteTokens,
  type Appearance
} from '../../shared/appearance'

function applyPalette(settings: Appearance): void {
  const { light, dark } = blendTheme(
    findTheme(settings, settings.theme) ?? appearanceThemes.raven,
    settings.weight
  )
  for (const token of paletteTokens) {
    document.documentElement.style.setProperty(
      `--color-${token}`,
      `light-dark(${light[token]}, ${dark[token]})`
    )
  }
}

let receivedUpdate = false
window.api.onAppearanceChanged((settings) => {
  receivedUpdate = true
  applyPalette(settings)
})
void window.api
  .getAppearance()
  .then(
    (settings) => {
      if (!receivedUpdate) applyPalette(settings)
    },
    () => undefined
  )
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        {window.location.hash === '#quick-access' ? <QuickAccess /> : <App />}
        <Tooltips />
      </StrictMode>
    )
  })
