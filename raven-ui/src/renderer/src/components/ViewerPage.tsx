import type { ViewerDocument } from '../workspace/viewer'
import { MetadataContent, RetrievedSectionContent } from './ResultContent'
import { ReconstructedFileContent } from './ReconstructedSources'
import './viewer-page.css'
import type { RetrievalWorkspace } from '../../../shared/retrieval'
import { AgentTurnChain } from './agent-chain/AgentTurnChain'
import { AgentSourceViewer } from './agent-chain/AgentSourceViewer'
import { MemoryMatchContent, PreferenceContent } from './agent-chain/MemoryPreferenceResults'

export function ViewerPage({
  document,
  connected = true,
  tabId = '',
  workspace
}: {
  document: ViewerDocument
  connected?: boolean
  tabId?: string
  workspace?: RetrievalWorkspace
}): React.JSX.Element {
  return (
    <section className="viewer-page">
      <header className="viewer-page__header">
        <span>Viewer</span>
        <h2 className="single-line-title" data-tooltip={document.title}>
          {document.title}
        </h2>
      </header>
      <div className="viewer-page__content" data-select-all-scope>
        {document.kind === 'agent-chain' ? (
          <AgentTurnChain
            conversationId={document.conversationId}
            turnId={document.turnId}
            connected={connected}
          />
        ) : document.kind === 'agent-source' ? (
          <AgentSourceViewer
            source={document.source}
            conversationId={document.conversationId}
            turnId={document.turnId}
            connected={connected}
            tabId={tabId}
            workspace={workspace}
          />
        ) : document.kind === 'memory-match' ? (
          <MemoryMatchContent item={document.item} />
        ) : document.kind === 'preference' ? (
          <PreferenceContent item={document.item} />
        ) : document.kind === 'metadata' ? (
          <MetadataContent item={document.item} title={document.title} />
        ) : document.kind === 'retrieved-section' ? (
          <RetrievedSectionContent section={document.section} agreement={document.agreement} />
        ) : (
          <ReconstructedFileContent file={document.file} />
        )}
      </div>
    </section>
  )
}
