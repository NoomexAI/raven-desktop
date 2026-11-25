import { UiIcon } from './UiIcon'
import { useContext } from 'react'
import type { ViewerDocument } from '../workspace/viewer'
import { ViewerContext } from '../workspace/viewer-context'

export function OpenInViewerButton({
  document
}: {
  document: ViewerDocument
}): React.JSX.Element | null {
  const open = useContext(ViewerContext)
  if (!open) return null
  return (
    <button
      type="button"
      className="viewer-open-button"
      aria-label={`Open ${document.title} in Viewer`}
      data-tooltip="Open in tab"
      onClick={() => open(structuredClone(document))}
    >
      <UiIcon name="open" />
      <span>Open in tab</span>
    </button>
  )
}
