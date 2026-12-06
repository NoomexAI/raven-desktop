import { useEffect, useState } from 'react'
import type { WindowViewAction } from '../../../shared/window-view'
import { TitleBarMenu, type MenuCommand } from './TitleBarMenu'

export function ViewMenu({
  panels,
  openQuickAccess
}: {
  panels: MenuCommand[]
  openQuickAccess: () => void
}): React.JSX.Element {
  const [fullScreen, setFullScreen] = useState<boolean>()
  useEffect(() => {
    let useSnapshot = true
    const unsubscribe = window.api.onWindowFullScreenChanged((value) => {
      useSnapshot = false
      setFullScreen(value)
    })
    void window.api.getWindowFullScreen().then(
      (value) => {
        if (useSnapshot) setFullScreen(value)
      },
      () => undefined
    )
    return () => {
      useSnapshot = false
      unsubscribe()
    }
  }, [])

  function change(action: WindowViewAction): void {
    void window.api.changeWindowView(action).catch((error) => {
      console.error('Could not change the window view.', error)
    })
  }

  return (
    <TitleBarMenu
      label="View"
      groups={[
        [
          { label: 'Zoom In', shortcut: 'zoomIn', run: () => change('zoom-in') },
          { label: 'Original Size', shortcut: 'zoomReset', run: () => change('zoom-reset') },
          { label: 'Zoom Out', shortcut: 'zoomOut', run: () => change('zoom-out') }
        ],
        [...panels, { label: 'Quick Access', run: openQuickAccess }],
        [
          {
            label: 'Full Screen',
            macRole: 'togglefullscreen',
            checked: fullScreen ?? false,
            disabled: fullScreen === undefined,
            run: () => change('toggle-full-screen')
          }
        ]
      ]}
    />
  )
}
