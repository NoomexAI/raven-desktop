import { useEffect, useState } from 'react'
import type { QuickAccessRoute, QuickAccessSection } from '../../../shared/backend'
import { quickAccessSections, defaultQuickAccessSection } from '../../../shared/backend'
import { useBackendStatus } from '../backend/useBackendStatus'
import { useModels } from '../backend/useModels'
import { IngestionPage } from './IngestionPage'
import { ModelsPage } from './ModelsPage'
import { ThemesPage } from './ThemesPage'
import { ConfigurationPage } from './ConfigurationPage'
import { GeneralPage } from './GeneralPage'
import './quick-access.css'

const sections = {
  general: 'General',
  configuration: 'Configuration',
  models: 'Models',
  ingestion: 'Ingestion',
  themes: 'Themes'
} as const

export function QuickAccess(): React.JSX.Element {
  const connected = useBackendStatus().state === 'connected'
  const configuration = useModels(connected)
  const [section, setSection] = useState<QuickAccessSection>(defaultQuickAccessSection)
  const [ingestion, setIngestion] = useState<QuickAccessRoute>()
  const [closeHovered, setCloseHovered] = useState(false)

  useEffect(() => {
    let useSnapshot = true
    const clearCloseHover = (): void => setCloseHovered(false)
    function navigate(route: QuickAccessRoute): void {
      clearCloseHover()
      setSection(route.section)
      if (route.section === 'ingestion') setIngestion(route)
    }
    window.addEventListener('blur', clearCloseHover)
    const unsubscribe = window.api.onQuickAccessRoute((route) => {
      useSnapshot = false
      navigate(route)
    })
    void window.api.getQuickAccessRoute().then(
      (route) => {
        if (useSnapshot) navigate(route)
      },
      () => undefined
    )
    return () => {
      useSnapshot = false
      window.removeEventListener('blur', clearCloseHover)
      unsubscribe()
    }
  }, [])

  return (
    <div className="quick-access">
      <header className="quick-access__header">
        <h1>Quick Access</h1>
        <button
          type="button"
          aria-label="Close Quick Access"
          data-pointer-hover={closeHovered ? '' : undefined}
          onPointerMove={(event) => {
            // Showing the window can put the button under a stationary pointer.
            if (event.pointerType !== 'touch' && (event.movementX || event.movementY)) {
              setCloseHovered(true)
            }
          }}
          onPointerLeave={() => setCloseHovered(false)}
          onClick={() => {
            setCloseHovered(false)
            void window.api.closeQuickAccess()
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </header>
      <div className="quick-access__body">
        <nav aria-label="Quick Access sections">
          {quickAccessSections.map((item) => (
            <button
              key={item}
              type="button"
              aria-current={item === section ? 'page' : undefined}
              onClick={() => setSection(item)}
            >
              {sections[item]}
            </button>
          ))}
        </nav>
        <main aria-labelledby="quick-access-section">
          <h2 id="quick-access-section">{sections[section]}</h2>
          <div hidden={section !== 'general'}>
            <GeneralPage />
          </div>
          <div hidden={section !== 'configuration'}>
            <ConfigurationPage connected={connected} />
          </div>
          <div hidden={section !== 'models'}>
            <ModelsPage connected={connected} configuration={configuration} layout="rows" />
          </div>
          <div hidden={section !== 'ingestion'}>
            <IngestionPage
              key={ingestion?.revision}
              initialKnowledge={ingestion?.knowledge}
              connected={connected}
            />
          </div>
          <div hidden={section !== 'themes'}>
            <ThemesPage manageThemes={false} />
          </div>
        </main>
      </div>
    </div>
  )
}
