import { UiIcon, type UiIconName } from './components/UiIcon'
import { useEffect, useReducer, useRef, useState } from 'react'
import ravenIcon from '../../../resources/icon.svg'
import { useBackendStatus } from './backend/useBackendStatus'
import { useIngestionQueue } from './backend/useIngestionQueue'
import { useModels } from './backend/useModels'
import { CommandPalette } from './components/CommandPalette'
import { TitleBarMenu } from './components/TitleBarMenu'
import { EditMenu } from './components/EditMenu'
import { ViewMenu } from './components/ViewMenu'
import { HelpPage } from './help/HelpPage'
import { KeyboardShortcutsDialog } from './help/KeyboardShortcutsDialog'
import { guides, topics, type Guide, type HelpLocation } from './help/topics'
import { ThemeToggleButton } from './components/ThemeToggleButton'
import { SettingsPage, type SettingsSection } from './components/SettingsPage'
import { ConversationsPanel, LibraryPanel } from './components/InvestigationPanels'
import {
  InvestigationCreationDialog,
  type InvestigationCreation,
  type InvestigationResource
} from './components/InvestigationCreationDialog'
import { StatusHistory } from './components/StatusHistory'
import { ToolsPanel } from './components/ToolsPanel'
import { WorkspaceTabs } from './components/WorkspaceTabs'
import { NavigationBrowser } from './components/NavigationBrowser'
import { workspaceTabsReducer } from './workspace/tabs'
import { focusFind } from './workspace/focus-find'
import { useKeyboardShortcuts } from './workspace/useKeyboardShortcuts'
import { RetrievalPage } from './components/RetrievalPage'
import { ReconstructionPage } from './components/ReconstructionPage'
import { FindPage } from './components/FindPage'
import { TimelineEditor } from './components/TimelineEditor'
import { useActivityRuns } from './backend/useActivityRuns'
import { useAgentRuns } from './backend/useAgentRuns'
import { AgentPanel } from './components/AgentPanel'
import { useRetrievalWorkspaces } from './backend/useRetrievalWorkspaces'
import { taskIsActive } from '../../shared/backend'
import { ViewerContext } from './workspace/viewer-context'
import { ViewerPage } from './components/ViewerPage'
import { useConversationAccess } from './backend/useConversationAccess'
import { ProfilesPage } from './components/ProfilesPage'
import { ActiveProfile } from './components/ActiveProfile'
import { useGeneralPreferences } from './preferences/general-context'
import { useWorkspacePreferences } from './workspace/useWorkspacePreferences'
import { ToolStateProvider } from './workspace/ToolStateProvider'
import type { ViewerDocument } from './workspace/viewer'
import { agentChainDocument } from './workspace/agent-documents'
import { usePack } from './pack/usePack'
import { PackPage } from './pack/PackPage'
import { PackImportDialog } from './pack/PackImportDialog'

const navigationItems = [
  'Conversations',
  'Tools',
  'Library',
  'Pack',
  'Profiles',
  'Settings',
  'Help'
] as const
const navigationIcons: Record<(typeof navigationItems)[number], UiIconName> = {
  Conversations: 'chat',
  Tools: 'tools',
  Library: 'library',
  Pack: 'archive',
  Profiles: 'profile',
  Settings: 'settings',
  Help: 'help'
}
const panelMinWidth = 170
const panelMaxWidth = 440
const rightPanelMaxWidth = 640
const rightPanelMaxWidthRatio = 0.5
const panelDefaultWidthRatio = 0.24
const leftPanelInitialWidth = 264
const panelMaxWidthRatio = 0.38
const navigationRailWidth = 52
const panelDividerWidth = 1
const panelResizeStep = 16

function PanelResizeHandle({
  side,
  width,
  maxWidth,
  onResize
}: {
  side: 'left' | 'right'
  width: number
  maxWidth: number
  onResize: (width: number) => void
}): React.JSX.Element {
  const drag = useRef<{ pointerId: number; x: number; width: number } | null>(null)
  const direction = side === 'left' ? 1 : -1

  function resize(nextWidth: number): void {
    onResize(Math.max(panelMinWidth, Math.min(maxWidth, nextWidth)))
  }

  return (
    <div
      className="panel-resize-handle"
      data-side={side}
      role="separator"
      aria-label={side === 'left' ? 'Resize left panel' : 'Resize right panel'}
      aria-controls={`${side}-panel`}
      aria-orientation="vertical"
      aria-valuemin={panelMinWidth}
      aria-valuemax={maxWidth}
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
          End: maxWidth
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

function StatusActivityIcon(): React.JSX.Element {
  return <span className="status-bar__activity" aria-hidden="true" />
}

function App(): React.JSX.Element {
  const { preferences } = useGeneralPreferences()
  const backend = useBackendStatus()
  const connected = backend.state === 'connected'
  const pack = usePack(backend.state === 'connected')
  const models = useModels(backend.state === 'connected')
  const ingestionQueue = useIngestionQueue()
  const retrievalWorkspaces = useRetrievalWorkspaces()
  const activityRuns = useActivityRuns()
  const agentRuns = useAgentRuns()
  const [pendingAgentSubmissions, setPendingAgentSubmissions] = useState(() => new Set<string>())
  const completedAgents = agentRuns
    .filter((run) => run.status === 'completed')
    .map((run) => run.id)
    .join(',')
  const appliedAgentTitles = useRef(new Set<string>())
  const activeActivities = activityRuns.filter(taskIsActive).length
  const activeRetrievals = [...retrievalWorkspaces.values()].filter((item) =>
    taskIsActive(item.retrieval)
  ).length
  const activeReconstructions = [...retrievalWorkspaces.values()].filter((item) =>
    taskIsActive(item.reconstruction)
  ).length
  const ingesting =
    ingestionQueue.mode === 'running' ||
    ingestionQueue.items.some(
      ({ id, status }) => id === ingestionQueue.activeId && status === 'running'
    )
  const checkingModels = models.checking || (!models.status && !models.error)
  const usesTrafficLights = navigator.platform.startsWith('Mac')
  const [leftPanelOpen, setLeftPanelOpen] = useState(true)
  const [rightPanelOpen, setRightPanelOpen] = useState(true)
  const [statusHistoryOpen, setStatusHistoryOpen] = useState(false)
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth)
  const [leftPanelOverride, setLeftPanelWidth] = useState<number>()
  const [rightPanelOverride, setRightPanelWidth] = useState<number>()
  const [activeView, setActiveView] = useState<(typeof navigationItems)[number]>(
    preferences.startupPage
  )
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('General')
  const [helpLocation, setHelpLocation] = useState<HelpLocation>({ guide: 'get-started' })
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [creatingResource, setCreatingResource] = useState<InvestigationResource>()
  const [creation, setCreation] = useState<InvestigationCreation>()
  const [workspace, dispatchWorkspace] = useReducer(workspaceTabsReducer, { tabs: [] })
  useEffect(() => window.api.onPackChanged(() => dispatchWorkspace({ type: 'clear' })), [])
  useEffect(() => window.api.onToggleStatusHistory(() => setStatusHistoryOpen((open) => !open)), [])
  const workspaceError = useWorkspacePreferences(
    workspace,
    dispatchWorkspace,
    backend.state === 'connected'
  )
  const activeConversation = workspace.tabs.find(
    (tab) => tab.id === workspace.activeId
  )?.conversation
  function openViewer(document: ViewerDocument): void {
    const existing = workspace.tabs.find((tab) => tab.viewer?.key === document.key)
    const conversation =
      document.kind === 'agent-chain' || document.kind === 'agent-source'
        ? workspace.tabs.find(
            (tab) => tab.conversation?.conversation_id === document.conversationId
          )?.conversation
        : undefined
    dispatchWorkspace({
      type: 'open',
      tab: {
        id: existing?.id ?? `viewer-${crypto.randomUUID()}`,
        title: `Viewer: ${document.title}`,
        kind: 'viewer',
        viewer: document,
        conversation
      }
    })
  }
  const conversationAccess = useConversationAccess(
    workspace.tabs.flatMap((tab) => (tab.conversation ? [tab.conversation.conversation_id] : [])),
    backend.state === 'connected'
  )
  useEffect(() => {
    for (const run of agentRuns) {
      if (!run.conversation || appliedAgentTitles.current.has(run.id)) continue
      appliedAgentTitles.current.add(run.id)
      dispatchWorkspace({ type: 'update-conversation', conversation: run.conversation })
    }
  }, [agentRuns])
  const isFullPage = activeView === 'Settings' || activeView === 'Help' || activeView === 'Profiles'
  const defaultPanelWidth = Math.max(panelMinWidth, windowWidth * panelDefaultWidthRatio)
  const maxPanelWidth = Math.min(
    Math.max(panelMaxWidth, defaultPanelWidth),
    windowWidth * panelMaxWidthRatio
  )
  const leftPanelWidth = Math.min(leftPanelOverride ?? leftPanelInitialWidth, maxPanelWidth)
  const maxRightPanelWidth = Math.min(
    Math.max(rightPanelMaxWidth, defaultPanelWidth),
    windowWidth * rightPanelMaxWidthRatio
  )
  const rightPanelWidth = Math.min(rightPanelOverride ?? defaultPanelWidth, maxRightPanelWidth)

  useEffect(() => {
    const updateWidth = (): void => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', updateWidth)
    updateWidth()
    return () => window.removeEventListener('resize', updateWidth)
  }, [])

  function openHelp(guide: Guide = 'get-started'): void {
    setHelpLocation({ guide })
    setActiveView('Help')
  }

  function openModels(): void {
    setSettingsSection('Models')
    setActiveView('Settings')
  }

  function openNavigationTool(): void {
    dispatchWorkspace({
      type: 'open',
      tab: {
        id: crypto.randomUUID(),
        title: 'Navigate',
        kind: 'navigation'
      }
    })
  }
  function openRetrievalTool(): void {
    dispatchWorkspace({
      type: 'open',
      tab: { id: crypto.randomUUID(), title: 'Retrieve', kind: 'retrieval' }
    })
  }

  function openPack(): void {
    if (isFullPage) setActiveView('Pack')
    const existing = workspace.tabs.find((tab) => tab.kind === 'pack')
    if (existing) dispatchWorkspace({ type: 'select', id: existing.id })
    else dispatchWorkspace({ type: 'open', tab: { id: 'pack', title: 'Pack', kind: 'pack' } })
  }

  function openIngestion(): void {
    void window.api.openQuickAccess('ingestion')
  }

  function openQuickAccess(): void {
    void window.api.openQuickAccess()
  }

  function toggleLeftPanel(): void {
    setLeftPanelOpen((open) => !open)
  }

  function toggleRightPanel(): void {
    setRightPanelOpen((open) => !open)
  }

  function closeTab(id = workspace.activeId): void {
    if (id) dispatchWorkspace({ type: 'close', id })
  }

  useKeyboardShortcuts((shortcut) => {
    if (isFullPage || document.querySelector('dialog:modal')) return
    if (shortcut === 'find') {
      focusFind(workspace.activeId)
      return
    }
    if ((shortcut !== 'nextTab' && shortcut !== 'previousTab') || workspace.tabs.length < 2) return
    const current = workspace.tabs.findIndex((tab) => tab.id === workspace.activeId)
    const step = shortcut === 'nextTab' ? 1 : -1
    const index = (current + step + workspace.tabs.length) % workspace.tabs.length
    const { id } = workspace.tabs[index]
    dispatchWorkspace({ type: 'select', id })
    requestAnimationFrame(() => document.getElementById('tab-' + id)?.focus())
  })

  function revealCreation(result: InvestigationCreation): void {
    setCreation(result)
    setCreatingResource(undefined)
    setActiveView(result.resource === 'conversation' ? 'Conversations' : 'Library')
    setLeftPanelOpen(true)
  }

  return (
    <>
      <header className={usesTrafficLights ? 'title-bar title-bar--mac' : 'title-bar'}>
        <div className="title-bar__content">
          <div className="title-bar__start">
            {!usesTrafficLights && (
              <img src={ravenIcon} width={22} height={22} alt="" draggable={false} />
            )}
            <div className="title-bar__menu" role="group" aria-label="Application menu">
              <TitleBarMenu
                label="File"
                groups={[
                  [
                    {
                      label: 'New Conversation',
                      shortcut: 'newConversation',
                      disabled: !connected,
                      run: () => setCreatingResource('conversation')
                    },
                    {
                      label: 'New Knowledge',
                      shortcut: 'newKnowledge',
                      disabled: !connected,
                      run: () => setCreatingResource('knowledge')
                    }
                  ],
                  [
                    { label: 'Ingest', run: openIngestion },
                    { label: 'Pack', run: openPack }
                  ],
                  [
                    {
                      label: 'Close Tab',
                      shortcut: 'closeTab',
                      disabled: !workspace.activeId,
                      run: () => closeTab()
                    },
                    {
                      label: 'Close Window',
                      shortcut: 'closeWindow',
                      run: () => void window.api.closeWindow()
                    }
                  ]
                ]}
              />
              <EditMenu
                openSettings={() => {
                  setSettingsSection('General')
                  setActiveView('Settings')
                }}
              />
              <ViewMenu
                openQuickAccess={openQuickAccess}
                panels={[
                  {
                    label: 'Left Panel',
                    shortcut: 'leftPanel',
                    checked: !isFullPage && leftPanelOpen,
                    disabled: isFullPage,
                    run: toggleLeftPanel
                  },
                  {
                    label: 'Agent Panel',
                    shortcut: 'agentPanel',
                    checked: !isFullPage && rightPanelOpen,
                    disabled: isFullPage,
                    run: toggleRightPanel
                  },
                  {
                    label: 'Status History',
                    shortcut: 'statusHistory',
                    checked: statusHistoryOpen,
                    run: () => setStatusHistoryOpen((open) => !open)
                  }
                ]}
              />
              <TitleBarMenu
                label="Help"
                groups={[
                  [{ label: 'Keyboard Shortcuts', run: () => setShortcutsOpen(true) }],
                  topics.map((guide) => ({ label: guides[guide], run: () => openHelp(guide) })),
                  [{ label: 'Full Guide', run: () => openHelp() }]
                ]}
              />
            </div>
          </div>
          <CommandPalette
            commands={
              new Map([
                ['Quick access', openQuickAccess],
                ['General', () => void window.api.openQuickAccess('general')],
                ['Models', () => void window.api.openQuickAccess('models')],
                ['Ingest', openIngestion],
                ['Themes', () => void window.api.openQuickAccess('themes')]
              ])
            }
          />
          <div className="title-bar__panels" role="group" aria-label="Title bar controls">
            <ThemeToggleButton />
            {!isFullPage && (
              <>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Left panel"
                  aria-controls="left-panel"
                  aria-expanded={leftPanelOpen}
                  data-tooltip={leftPanelOpen ? 'Hide left panel' : 'Show left panel'}
                  onClick={toggleLeftPanel}
                >
                  <PanelIcon side="left" />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Right panel"
                  aria-controls="right-panel"
                  aria-expanded={rightPanelOpen}
                  data-tooltip={rightPanelOpen ? 'Hide right panel' : 'Show right panel'}
                  onClick={toggleRightPanel}
                >
                  <PanelIcon side="right" />
                </button>
              </>
            )}
            {usesTrafficLights && (
              <img
                className="title-bar__brand"
                src={ravenIcon}
                width={22}
                height={22}
                alt=""
                draggable={false}
              />
            )}
          </div>
        </div>
      </header>
      <div
        className="workbench"
        style={
          {
            '--navigation-rail-width': `${navigationRailWidth}px`,
            '--panel-divider-width': `${panelDividerWidth}px`
          } as React.CSSProperties
        }
      >
        <nav className="navigation-rail" aria-label="Workspace tools">
          {navigationItems.map((item) => (
            <button
              key={item}
              className={
                item === 'Profiles' ? 'icon-button navigation-rail__bottom' : 'icon-button'
              }
              type="button"
              aria-label={item}
              aria-pressed={activeView === item && (isFullPage || leftPanelOpen)}
              data-tooltip={item}
              onClick={() => {
                if (item === 'Help') {
                  if (activeView !== 'Help') openHelp()
                  return
                }
                if (item === 'Settings') setSettingsSection('General')
                setActiveView(item)
                if (
                  item === 'Conversations' ||
                  item === 'Tools' ||
                  item === 'Library' ||
                  item === 'Pack'
                ) {
                  setLeftPanelOpen((open) => item !== activeView || !open)
                }
              }}
            >
              {item === 'Profiles' || item === 'Tools' ? (
                <svg
                  viewBox="0 0 20 20"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={item === 'Tools' ? 0.94 : 1.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d={
                      item === 'Profiles'
                        ? 'M13 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M4 17v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2'
                        : 'M12 3a5 5 0 0 0-5.8 6.3l-3.9 3.9a2.1 2.1 0 0 0 3 3l3.9-3.9A5 5 0 0 0 16.7 6L13 9l-3-3z'
                    }
                  />
                </svg>
              ) : (
                <UiIcon name={navigationIcons[item]} size={22} />
              )}
            </button>
          ))}
        </nav>
        {activeView === 'Profiles' ? (
          <ProfilesPage />
        ) : activeView === 'Settings' ? (
          <SettingsPage
            sidebarWidth={leftPanelInitialWidth}
            section={settingsSection}
            onSelect={setSettingsSection}
            connected={backend.state === 'connected'}
            configuration={models}
          />
        ) : activeView === 'Help' ? (
          <HelpPage
            sidebarWidth={leftPanelInitialWidth}
            location={helpLocation}
            onNavigate={setHelpLocation}
          />
        ) : null}
        <>
          <aside
            id="left-panel"
            tabIndex={-1}
            className="side-panel side-panel--left"
            style={{ '--panel-width': `${leftPanelWidth}px` } as React.CSSProperties}
            aria-label={activeView}
            data-open={leftPanelOpen}
            inert={!leftPanelOpen}
            hidden={isFullPage}
          >
            <div className="side-panel__content">
              {activeView === 'Conversations' && (
                <ConversationsPanel
                  lastConversationId={workspace.lastConversationId}
                  refreshKey={completedAgents}
                  connected={connected}
                  creation={creation?.resource === 'conversation' ? creation : undefined}
                  onCreate={() => setCreatingResource('conversation')}
                  activeConversation={
                    workspace.tabs.find((tab) => tab.id === workspace.activeId)?.conversation
                  }
                  onOpen={(conversation) =>
                    dispatchWorkspace({
                      type: 'open',
                      tab: {
                        id: `conversation-${conversation.conversation_id}`,
                        title: conversation.title || 'Untitled conversation',
                        kind: 'timeline',
                        conversation
                      }
                    })
                  }
                  onUpdate={(conversation) =>
                    dispatchWorkspace({ type: 'update-conversation', conversation })
                  }
                  onDelete={(id) => dispatchWorkspace({ type: 'close', id: `conversation-${id}` })}
                />
              )}
              {activeView === 'Library' && (
                <LibraryPanel
                  connected={connected}
                  creation={creation?.resource === 'knowledge' ? creation : undefined}
                  onCreate={() => setCreatingResource('knowledge')}
                />
              )}
              {activeView === 'Pack' && <PackPage model={pack} compact onExpand={openPack} />}
              {activeView === 'Tools' && (
                <ToolsPanel
                  onOpen={openNavigationTool}
                  onRetrieve={openRetrievalTool}
                  onReconstruct={() =>
                    dispatchWorkspace({
                      type: 'open',
                      tab: { id: crypto.randomUUID(), title: 'Reconstruct', kind: 'reconstruction' }
                    })
                  }
                  onFind={() =>
                    dispatchWorkspace({
                      type: 'open',
                      tab: { id: crypto.randomUUID(), title: 'Find', kind: 'find' }
                    })
                  }
                />
              )}
            </div>
          </aside>
          {!isFullPage && leftPanelOpen && (
            <PanelResizeHandle
              side="left"
              width={leftPanelWidth}
              maxWidth={maxPanelWidth}
              onResize={setLeftPanelWidth}
            />
          )}
          <ViewerContext.Provider value={openViewer}>
            <WorkspaceTabs
              state={workspace}
              hidden={isFullPage}
              onSelect={(id) => dispatchWorkspace({ type: 'select', id })}
              onClose={closeTab}
              onReorder={(id, targetId, side) =>
                dispatchWorkspace({ type: 'move', id, targetId, side })
              }
            >
              {(id) => (
                <ToolStateProvider
                  state={workspace.tabs.find((tab) => tab.id === id)?.toolState}
                  tabId={id}
                  dispatch={dispatchWorkspace}
                >
                  {workspace.tabs.find((tab) => tab.id === id)?.kind === 'pack' ? (
                    <PackPage model={pack} />
                  ) : workspace.tabs.find((tab) => tab.id === id)?.viewer ? (
                    <ViewerPage
                      document={workspace.tabs.find((tab) => tab.id === id)!.viewer!}
                      connected={backend.state === 'connected'}
                      tabId={id}
                      workspace={retrievalWorkspaces.get(id)}
                    />
                  ) : workspace.tabs.find((tab) => tab.id === id)?.kind === 'retrieval' ? (
                    <RetrievalPage
                      tabId={id}
                      connected={backend.state === 'connected'}
                      workspace={retrievalWorkspaces.get(id)}
                    />
                  ) : workspace.tabs.find((tab) => tab.id === id)?.kind === 'find' ? (
                    <FindPage connected={backend.state === 'connected'} />
                  ) : workspace.tabs.find((tab) => tab.id === id)?.kind === 'reconstruction' ? (
                    <ReconstructionPage
                      tabId={id}
                      connected={backend.state === 'connected'}
                      workspace={retrievalWorkspaces.get(id)}
                    />
                  ) : workspace.tabs.find((tab) => tab.id === id)?.conversation ? (
                    <TimelineEditor
                      access={conversationAccess.get(
                        workspace.tabs.find((tab) => tab.id === id)!.conversation!.conversation_id
                      )}
                      agentRevision={agentRuns
                        .filter(
                          (run) =>
                            run.conversationId ===
                            workspace.tabs.find((tab) => tab.id === id)?.conversation
                              ?.conversation_id
                        )
                        .map((run) => `${run.id}:${run.status}`)
                        .join(',')}
                      agentBusy={
                        pendingAgentSubmissions.has(
                          workspace.tabs.find((tab) => tab.id === id)!.conversation!.conversation_id
                        ) ||
                        agentRuns.some(
                          (run) =>
                            run.conversationId ===
                              workspace.tabs.find((tab) => tab.id === id)?.conversation
                                ?.conversation_id && taskIsActive(run)
                        )
                      }
                      conversation={workspace.tabs.find((tab) => tab.id === id)!.conversation!}
                      connected={backend.state === 'connected'}
                      runs={activityRuns}
                      agentRuns={agentRuns}
                    />
                  ) : (
                    <NavigationBrowser connected={backend.state === 'connected'} />
                  )}
                </ToolStateProvider>
              )}
            </WorkspaceTabs>
          </ViewerContext.Provider>
          {!isFullPage && rightPanelOpen && (
            <PanelResizeHandle
              side="right"
              width={rightPanelWidth}
              maxWidth={maxRightPanelWidth}
              onResize={setRightPanelWidth}
            />
          )}
          <aside
            id="right-panel"
            className="side-panel side-panel--right"
            style={{ '--panel-width': `${rightPanelWidth}px` } as React.CSSProperties}
            aria-label="Agent"
            data-open={rightPanelOpen}
            inert={!rightPanelOpen}
            hidden={isFullPage}
          >
            <div className="side-panel__content">
              <AgentPanel
                onOpenChain={(turnId, query) => {
                  if (activeConversation)
                    openViewer(
                      agentChainDocument(activeConversation.conversation_id, turnId, query)
                    )
                }}
                submitting={
                  !!activeConversation &&
                  pendingAgentSubmissions.has(activeConversation.conversation_id)
                }
                onSubmissionChange={(id, pending) =>
                  setPendingAgentSubmissions((previous) => {
                    const next = new Set(previous)
                    if (pending) next.add(id)
                    else next.delete(id)
                    return next
                  })
                }
                access={
                  activeConversation
                    ? conversationAccess.get(activeConversation.conversation_id)
                    : undefined
                }
                llmModel={
                  backend.state === 'connected' && models.status?.models_loaded
                    ? models.status.models.llm?.model
                    : undefined
                }
                conversation={activeConversation}
                connected={backend.state === 'connected'}
                runs={agentRuns}
                modelsReady={models.status?.models_loaded === true && !models.applying}
                activityBusy={activityRuns.some(
                  (run) =>
                    run.conversationId === activeConversation?.conversation_id && taskIsActive(run)
                )}
              />
            </div>
          </aside>
        </>
      </div>
      <footer className="status-bar">
        <div className="status-bar__statuses" role="status" aria-label="Application status">
          {workspaceError && (
            <span data-tooltip={workspaceError}>Workspace preferences unavailable</span>
          )}
          {backend.state === 'starting' && (
            <div className="status-bar__item">
              <StatusActivityIcon />
              <span>Starting RAVEN…</span>
            </div>
          )}
          {backend.state === 'connected' && <span>Backend connected</span>}
          {backend.state === 'connected' && (
            <button
              className="status-bar__models"
              type="button"
              data-tooltip="Open model settings"
              onClick={openModels}
            >
              {(models.applying || checkingModels) && <StatusActivityIcon />}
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
          {agentRuns.some(taskIsActive) && (
            <div className="status-bar__item status-bar__investigation">
              <StatusActivityIcon />
              <span>Agent running…</span>
            </div>
          )}
          {activeActivities > 0 && (
            <div className="status-bar__item status-bar__investigation">
              <StatusActivityIcon />
              <span>
                {activeActivities === 1
                  ? 'Activity running…'
                  : `${activeActivities} activities running…`}
              </span>
            </div>
          )}
          {activeRetrievals > 0 && (
            <div className="status-bar__item status-bar__investigation">
              <StatusActivityIcon />
              <span>
                {activeRetrievals === 1
                  ? 'Retrieval running…'
                  : `${activeRetrievals} retrievals running…`}
              </span>
            </div>
          )}
          {activeReconstructions > 0 && (
            <div className="status-bar__item status-bar__investigation">
              <StatusActivityIcon />
              <span>
                {activeReconstructions === 1
                  ? 'Reconstruction running…'
                  : `${activeReconstructions} reconstructions running…`}
              </span>
            </div>
          )}
          {backend.state === 'connected' && ingesting && (
            <div className="status-bar__item status-bar__ingestion">
              <StatusActivityIcon />
              <span>
                {ingestionQueue.mode === 'cancelling'
                  ? 'Cancelling ingestion…'
                  : ingestionQueue.mode === 'paused'
                    ? 'Pausing ingestion…'
                    : 'Ingesting files…'}
              </span>
            </div>
          )}
          {backend.state === 'unavailable' && (
            <span data-tooltip={backend.message}>Backend unavailable. {backend.message}</span>
          )}
        </div>
        <ActiveProfile onClick={() => setActiveView('Profiles')} />
        <StatusHistory
          sidebarWidth={navigationRailWidth + leftPanelInitialWidth + panelDividerWidth}
          open={statusHistoryOpen}
          onOpenChange={setStatusHistoryOpen}
        />
      </footer>
      {creatingResource && (
        <InvestigationCreationDialog
          key={creatingResource}
          resource={creatingResource}
          connected={connected}
          onClose={() => setCreatingResource(undefined)}
          onCreated={revealCreation}
        />
      )}
      {shortcutsOpen && <KeyboardShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {pack.preview && pack.catalog && (
        <PackImportDialog
          preview={pack.preview}
          catalog={pack.catalog}
          onClose={pack.closePreview}
          onImported={pack.imported}
        />
      )}
    </>
  )
}

export default App
