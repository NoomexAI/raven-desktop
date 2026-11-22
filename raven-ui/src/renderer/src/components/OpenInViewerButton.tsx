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
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M11 3h6v6M17 3l-8 8M8 4H3v13h13v-5" />
      </svg>
      <span>Open in tab</span>
    </button>
  )
}
