import './navigation-tools.css'

export function ToolsPanel({ onOpen }: { onOpen: () => void }): React.JSX.Element {
  return (
    <div className="tools-panel">
      <h2>Tools</h2>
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
    </div>
  )
}
