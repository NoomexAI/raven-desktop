import { useRef, useState } from 'react'
import ravenIcon from '../../../resources/icon.svg'
import { useBackendStatus } from './backend/useBackendStatus'
import { useModels } from './backend/useModels'
import { CommandPalette } from './components/CommandPalette'
import { SettingsPage, type SettingsSection } from './components/SettingsPage'
import { ConversationsPanel, LibraryPanel } from './components/InvestigationPanels'

const menuLabels = ['File', 'Edit', 'View', 'Help']
const navigationItems = ['Conversations', 'Search', 'Library', 'Settings', 'Help'] as const
const navigationIcons: Record<(typeof navigationItems)[number], string> = {
  Library: 'M3 4h3v12H3z M8.5 4h3v12h-3z M13.5 5l2.7-.8 3 11.2-2.7.8z',
  Search: 'M13.5 8.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 12l4.5 4.5',
  Conversations:
    'M4 4h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8l-4 3v-3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M6.5 8h7 M6.5 11h5',
  Settings: 'M3 5h14 M3 10h14 M3 15h14 M7 3v4 M13 8v4 M8 13v4',
  Help: 'M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z M8 7.5a2 2 0 1 1 3.1 1.7c-.8.5-1.1 1-1.1 1.8 M10 13.8h.01'
}
const panelMinWidth = 160
const panelMaxWidth = 440
const panelInitialWidth = 250
const panelResizeStep = 16

function PanelResizeHandle({
  side,
  width,
  onResize
}: {
  side: 'left' | 'right'
  width: number
  onResize: (width: number) => void
}): React.JSX.Element {
  const drag = useRef<{ pointerId: number; x: number; width: number } | null>(null)
  const direction = side === 'left' ? 1 : -1

  function resize(nextWidth: number): void {
    onResize(Math.max(panelMinWidth, Math.min(panelMaxWidth, nextWidth)))
  }

  return (
    <div
      className="panel-resize-handle"
      role="separator"
      aria-label={side === 'left' ? 'Resize left panel' : 'Resize right panel'}
      aria-controls={`${side}-panel`}
      aria-orientation="vertical"
      aria-valuemin={panelMinWidth}
      aria-valuemax={panelMaxWidth}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        event.preventDefault()
        const handle = event.currentTarget
        const panel = side === 'left' ? handle.previousElementSibling : handle.nextElementSibling
        drag.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          width: panel?.getBoundingClientRect().width ?? width
        }
        handle.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (start?.pointerId === event.pointerId) {
          resize(start.width + direction * (event.clientX - start.x))
        }
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null
      }}
      onKeyDown={(event) => {
        const widths: Record<string, number> = {
          ArrowLeft: width - direction * panelResizeStep,
          ArrowRight: width + direction * panelResizeStep,
          Home: panelMinWidth,
          End: panelMaxWidth
        }
        const nextWidth = widths[event.key]
        if (nextWidth === undefined) return
        event.preventDefault()
        resize(nextWidth)
      }}
    />
  )
}

function PanelIcon({ side }: { side: 'left' | 'right' }): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <rect
        x="2.5"
        y="4"
        width="15"
        height="12"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d={side === 'left' ? 'M7 4v12' : 'M13 4v12'} stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function App(): React.JSX.Element {
  const backend = useBackendStatus()
  const models = useModels(backend.state === 'connected')
  const usesTrafficLights = navigator.platform.startsWith('Mac')
  const [leftPanelOpen, setLeftPanelOpen] = useState(true)
  const [rightPanelOpen, setRightPanelOpen] = useState(true)
  const [leftPanelWidth, setLeftPanelWidth] = useState(panelInitialWidth)
  const [rightPanelWidth, setRightPanelWidth] = useState(panelInitialWidth)
  const [activeView, setActiveView] = useState<(typeof navigationItems)[number]>(navigationItems[0])
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('Models')
  const isFullPage = activeView === 'Settings' || activeView === 'Help'

  function openModels(): void {
    setSettingsSection('Models')
    setActiveView('Settings')
  }

  return (
    <>
      <header className={usesTrafficLights ? 'title-bar title-bar--mac' : 'title-bar'}>
        <div className="title-bar__content">
          <div className="title-bar__start">
            <img src={ravenIcon} width={22} height={22} alt="" draggable={false} />
            <div className="title-bar__menu" role="group" aria-label="Application menu">
              {menuLabels.map((label) => (
                <button key={label} type="button">
                  {label}
                </button>
              ))}
            </div>
          </div>
          <CommandPalette
            commands={new Map([
              ['/qaccess', () => void window.api.openQuickAccess()],
              ['/models', () => void window.api.openQuickAccess('models')],
              ['/ingest', () => void window.api.openQuickAccess('ingestion')]
            ])}
          />
          {!isFullPage && (
            <div className="title-bar__panels" role="group" aria-label="Panel controls">
              <button
                className="icon-button"
                type="button"
                aria-label="Left panel"
                aria-controls="left-panel"
                aria-expanded={leftPanelOpen}
                title={leftPanelOpen ? 'Hide left panel' : 'Show left panel'}
                onClick={() => setLeftPanelOpen((open) => !open)}
              >
                <PanelIcon side="left" />
              </button>
              <button
                className="icon-button"
                type="button"
                aria-label="Right panel"
                aria-controls="right-panel"
                aria-expanded={rightPanelOpen}
                title={rightPanelOpen ? 'Hide right panel' : 'Show right panel'}
                onClick={() => setRightPanelOpen((open) => !open)}
              >
                <PanelIcon side="right" />
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="workbench">
        <nav className="navigation-rail" aria-label="Workspace tools">
          {navigationItems.map((item) => (
            <button
              key={item}
              className={
                item === 'Settings' ? 'icon-button navigation-rail__bottom' : 'icon-button'
              }
              type="button"
              aria-label={item}
              aria-pressed={activeView === item && (isFullPage || leftPanelOpen)}
              title={item}
              onClick={() => {
                setActiveView(item)
                if (item === 'Conversations' || item === 'Search' || item === 'Library') {
                  setLeftPanelOpen(true)
                }
              }}
            >
              <svg
                viewBox="0 0 20 20"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={navigationIcons[item]} />
              </svg>
            </button>
          ))}
        </nav>
        {activeView === 'Settings' ? (
          <SettingsPage
            section={settingsSection}
            onSelect={setSettingsSection}
            connected={backend.state === 'connected'}
            configuration={models}
          />
        ) : activeView === 'Help' ? (
          <main className="workspace full-page" aria-labelledby="full-page-title">
            <h1 id="full-page-title">{activeView}</h1>
          </main>
        ) : (
          <>
            <aside
              id="left-panel"
              className="side-panel side-panel--left"
              style={{ width: leftPanelWidth }}
              aria-label={activeView}
              hidden={!leftPanelOpen}
            >
              {leftPanelOpen && activeView === 'Conversations' && (
                <ConversationsPanel connected={backend.state === 'connected'} />
              )}
              {leftPanelOpen && activeView === 'Library' && (
                <LibraryPanel connected={backend.state === 'connected'} />
              )}
              {activeView === 'Search' && <h2>Search</h2>}
            </aside>
            {leftPanelOpen && (
              <PanelResizeHandle side="left" width={leftPanelWidth} onResize={setLeftPanelWidth} />
            )}
            <main className="workspace" aria-label="Workspace" />
            {rightPanelOpen && (
              <PanelResizeHandle
                side="right"
                width={rightPanelWidth}
                onResize={setRightPanelWidth}
              />
            )}
            <aside
              id="right-panel"
              className="side-panel side-panel--right"
              style={{ width: rightPanelWidth }}
              aria-label="Details"
              hidden={!rightPanelOpen}
            >
              <h2>Details</h2>
            </aside>
          </>
        )}
      </div>
      <footer className="status-bar" role="status" aria-label="Application status">
        {backend.state === 'starting' && <span>Starting RAVEN…</span>}
        {backend.state === 'connected' && <span>Backend connected</span>}
        {backend.state === 'connected' && (
          <button
            className="status-bar__models"
            type="button"
            title="Open model settings"
            onClick={openModels}
          >
            {models.applying
              ? 'Configuring models…'
              : models.status
                ? models.status.models_loaded
                  ? 'Models ready'
                  : 'Models not configured'
                : models.error
                  ? 'Model status unavailable'
                  : 'Checking models…'}
          </button>
        )}
        {backend.state === 'unavailable' && (
          <span title={backend.message}>Backend unavailable. {backend.message}</span>
        )}
      </footer>
    </>
  )
}

export default App
