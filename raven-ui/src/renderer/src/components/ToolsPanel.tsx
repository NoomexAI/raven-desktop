import './navigation-tools.css'

export function ToolsPanel({
  onOpen,
  onRetrieve,
  onFind,
  onReconstruct
}: {
  onOpen: () => void
  onRetrieve: () => void
  onFind: () => void
  onReconstruct: () => void
}): React.JSX.Element {
  return (
    <div className="tools-panel">
      <h2>Tools</h2>
      <button
        type="button"
        onClick={onFind}
        data-tooltip="Find exact text in documents without a model"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" />
        </svg>
        <span>Find</span>
      </button>
      <button
        type="button"
        onClick={onOpen}
        data-tooltip="Browse knowledges, files, and document sections"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="7.5" />
          <path d="m13.5 6.5-2 5-5 2 2-5z" />
        </svg>
        <span>Navigate</span>
      </button>
      <button
        type="button"
        onClick={onRetrieve}
        data-tooltip="Retrieve sections and reconstruct their sources"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4M6 7h5M6 10h4" />
        </svg>
        <span>Retrieve</span>
      </button>
      <button
        type="button"
        onClick={onReconstruct}
        data-tooltip="Reconstruct source files from an evidence JSON export"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          aria-hidden="true"
        >
          <path d="M5 2.5h7l3 3V10M12 2.5v4h4M5 2.5v15h6M8 9h4M8 12h2M13 14h5m-2-2 2 2-2 2" />
        </svg>
        <span>Reconstruct</span>
      </button>
    </div>
  )
}
