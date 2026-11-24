import { useState } from 'react'
import './navigation-tools.css'

const toolDetails = {
  find: {
    name: 'Find',
    description: 'Locate exact text in your documents, with highlighted matches in each section.',
    inputs: 'Search text, scope, and matching options.',
    output: 'Matching document sections.',
    models: 'No model required.'
  },
  navigate: {
    name: 'Navigate',
    description: 'Explore the library from knowledges to files and individual document sections.',
    inputs: 'Choose a knowledge, then a file.',
    output: 'Section metadata or stored content.',
    models: 'No model required.'
  },
  retrieve: {
    name: 'Retrieve',
    description:
      'Find relevant sections for a question, then reconstruct their sources or export the evidence.',
    inputs: 'A question, scope, and retrieval method.',
    output: 'Retrieved sections and evidence references.',
    models: 'Embedding model, language model, or both, depending on the method.'
  },
  reconstruct: {
    name: 'Reconstruct',
    description: 'Use exported evidence to rebuild the source context around retrieved sections.',
    inputs: 'An evidence JSON file and reconstruction options.',
    output: 'Stored source text with retrieved sections highlighted.',
    models: 'No model required. Source documents must still be in the library.'
  }
} as const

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
  const [selectedTool, setSelectedTool] = useState<keyof typeof toolDetails>('find')
  const details = toolDetails[selectedTool]
  return (
    <div className="tools-panel">
      <h2>Tools</h2>
      <button
        type="button"
        onClick={onFind}
        onPointerEnter={() => setSelectedTool('find')}
        onFocus={() => setSelectedTool('find')}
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
        onPointerEnter={() => setSelectedTool('navigate')}
        onFocus={() => setSelectedTool('navigate')}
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
        onPointerEnter={() => setSelectedTool('retrieve')}
        onFocus={() => setSelectedTool('retrieve')}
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
        onPointerEnter={() => setSelectedTool('reconstruct')}
        onFocus={() => setSelectedTool('reconstruct')}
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
      <section className="tools-panel__details" aria-label="Tool details" aria-live="polite">
        <span className="tools-panel__details-label">Tool details</span>
        <h3>{details.name}</h3>
        <p>{details.description}</p>
        <dl>
          <div>
            <dt>Inputs</dt>
            <dd>{details.inputs}</dd>
          </div>
          <div>
            <dt>Results</dt>
            <dd>{details.output}</dd>
          </div>
          <div>
            <dt>Models</dt>
            <dd>{details.models}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}
