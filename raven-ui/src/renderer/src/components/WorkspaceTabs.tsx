import { useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { WorkspaceTabsState } from '../workspace/tabs'
import { useTabDrag } from '../workspace/useTabDrag'
import './workspace-tabs.css'

export function WorkspaceTabs({
  state,
  hidden,
  onSelect,
  onClose,
  onReorder,
  onOpen,
  children
}: {
  state: WorkspaceTabsState
  hidden: boolean
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onReorder: (id: string, targetId: string, side: 'before' | 'after') => void
  onOpen: () => void
  children: (id: string) => ReactNode
}): React.JSX.Element {
  const bar = useRef<HTMLDivElement>(null)
  const drag = useTabDrag(bar, onReorder)
  function focus(id: string): void {
    bar.current?.querySelector<HTMLButtonElement>(`[id="tab-${id}"]`)?.focus()
  }
  return (
    <main className="workspace workspace-tabs" aria-label="Workspace" hidden={hidden}>
      {state.tabs.length ? (
        <>
          <div className="workspace-tabs__bar" role="tablist" aria-label="Workspace tabs" ref={bar}>
            {state.tabs.map((tab, index) => (
              <div
                key={tab.id}
                className="workspace-tabs__tab"
                data-tab-id={tab.id}
                data-dragging={drag.preview?.id === tab.id}
                data-drop-edge={
                  drag.preview?.target?.id === tab.id ? drag.preview.target.side : undefined
                }
                data-active={tab.id === state.activeId}
                role="presentation"
              >
                <button
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-controls={`panel-${tab.id}`}
                  aria-selected={tab.id === state.activeId}
                  tabIndex={tab.id === state.activeId ? 0 : -1}
                  data-tooltip={tab.title}
                  aria-description="Drag to reorder, or use Alt+Shift+Left or Right arrow."
                  onPointerDown={(event) => drag.start(event, tab)}
                  onPointerMove={drag.move}
                  onPointerUp={drag.end}
                  onPointerCancel={drag.cancel}
                  onLostPointerCapture={drag.cancel}
                  onDragStart={(event) => event.preventDefault()}
                  onClick={() => {
                    if (!drag.consumeClick()) onSelect(tab.id)
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.altKey &&
                      event.shiftKey &&
                      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
                    ) {
                      event.preventDefault()
                      const neighbor = state.tabs[index + (event.key === 'ArrowLeft' ? -1 : 1)]
                      if (neighbor) {
                        onReorder(
                          tab.id,
                          neighbor.id,
                          event.key === 'ArrowLeft' ? 'before' : 'after'
                        )
                        requestAnimationFrame(() => focus(tab.id))
                      }
                      return
                    }
                    const next =
                      event.key === 'ArrowRight'
                        ? (index + 1) % state.tabs.length
                        : event.key === 'ArrowLeft'
                          ? (index - 1 + state.tabs.length) % state.tabs.length
                          : event.key === 'Home'
                            ? 0
                            : event.key === 'End'
                              ? state.tabs.length - 1
                              : undefined
                    if (next !== undefined) {
                      event.preventDefault()
                      onSelect(state.tabs[next].id)
                      focus(state.tabs[next].id)
                    } else if (event.key === 'Delete') {
                      event.preventDefault()
                      onClose(tab.id)
                      const neighbor = state.tabs[index + 1] ?? state.tabs[index - 1]
                      if (neighbor) requestAnimationFrame(() => focus(neighbor.id))
                    }
                  }}
                >
                  <span>{tab.title}</span>
                </button>
                <button
                  type="button"
                  className="workspace-tabs__close"
                  aria-label={`Close ${tab.title}`}
                  data-tooltip="Close tab"
                  onClick={() => {
                    onClose(tab.id)
                    if (tab.id === state.activeId) {
                      const neighbor = state.tabs[index + 1] ?? state.tabs[index - 1]
                      if (neighbor) requestAnimationFrame(() => focus(neighbor.id))
                    }
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="m3 3 10 10m0-10L3 13" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          {state.tabs.map((tab) => (
            <div
              className="workspace-tabs__panel"
              key={tab.id}
              id={`panel-${tab.id}`}
              role="tabpanel"
              aria-labelledby={`tab-${tab.id}`}
              hidden={tab.id !== state.activeId}
              tabIndex={0}
            >
              {children(tab.id)}
            </div>
          ))}
        </>
      ) : (
        <div className="workspace-tabs__empty">
          <h1>Explore your documents</h1>
          <p>Open Navigate to browse knowledges, files, and sections.</p>
          <button type="button" onClick={onOpen}>
            Navigate
          </button>
        </div>
      )}
      {drag.preview &&
        createPortal(
          <div
            className="workspace-tabs__ghost"
            aria-hidden="true"
            style={{
              width: drag.preview.width,
              height: drag.preview.height,
              transform: `translate3d(${drag.preview.left}px, ${drag.preview.top}px, 0)`
            }}
          >
            <span>{drag.preview.title}</span>
            <svg width="14" height="14" viewBox="0 0 16 16">
              <path d="m3 3 10 10m0-10L3 13" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </div>,
          document.body
        )}
    </main>
  )
}
