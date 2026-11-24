import type { ModelConfiguration } from '../backend/useModels'
import { ModelsPage } from './ModelsPage'
import { ThemesPage } from './ThemesPage'
import { ConfigurationPage } from './ConfigurationPage'
import { GeneralPage } from './GeneralPage'
import './settings-page.css'

const sections = ['General', 'Configuration', 'Models', 'Themes'] as const
export type SettingsSection = (typeof sections)[number]

export function SettingsPage({
  sidebarWidth,
  section,
  onSelect,
  connected,
  configuration
}: {
  sidebarWidth: number
  section: SettingsSection
  onSelect: (section: SettingsSection) => void
  connected: boolean
  configuration: ModelConfiguration
}): React.JSX.Element {
  return (
    <main
      className="workspace settings-page"
      style={{ gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }}
      aria-labelledby="settings-title"
    >
      <nav className="settings-page__nav" aria-label="Settings sections">
        <h1 id="settings-title">Settings</h1>
        {sections.map((item) => (
          <button
            type="button"
            key={item}
            aria-current={section === item ? 'page' : undefined}
            onClick={() => onSelect(item)}
          >
            {item}
          </button>
        ))}
      </nav>
      <div className="settings-page__content">
        <h2>{section}</h2>
        {section === 'General' && <GeneralPage />}
        {section === 'Models' && (
          <ModelsPage connected={connected} configuration={configuration} layout="rows" />
        )}
        {section === 'Themes' && <ThemesPage />}
        {section === 'Configuration' && <ConfigurationPage connected={connected} />}
      </div>
    </main>
  )
}
