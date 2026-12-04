import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { flushTimelineSaves } from './workspace/timeline-saves'
import { errorMessage } from './backend/errorMessage'
import App from './App'
import { QuickAccess } from './components/QuickAccess'
import { BootstrapPage } from './components/BootstrapPage'
import { Tooltips } from './components/Tooltip'
import { GeneralProvider } from './preferences/GeneralProvider'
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

function startWorkspace(): void {
  let receivedUpdate = false
  window.api.onFlushTimelines((token) => {
    // Commit pending React edits before waiting for their IPC save acknowledgements.
    try {
      flushSync(() => {})
    } catch (error) {
      window.api.completeTimelineFlush(token, errorMessage(error))
      return
    }
    void flushTimelineSaves().then(
      () => window.api.completeTimelineFlush(token),
      (error) => window.api.completeTimelineFlush(token, errorMessage(error))
    )
  })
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
    .then(async () => {
      const initial = await window.api.getGeneral().catch(() => undefined)
      createRoot(document.getElementById('root')!).render(
        <StrictMode>
          <GeneralProvider initial={initial}>
            {window.location.hash === '#quick-access' ? <QuickAccess /> : <App />}
          </GeneralProvider>
          <Tooltips />
        </StrictMode>
      )
    })
}

if (new URL(window.location.href).searchParams.get('bootstrap') === '1') {
  createRoot(document.getElementById('root')!).render(
    <>
      <BootstrapPage />
      <Tooltips />
    </>
  )
} else {
  startWorkspace()
}
