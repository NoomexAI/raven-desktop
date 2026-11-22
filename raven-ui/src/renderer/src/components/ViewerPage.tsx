import type { ViewerDocument } from '../workspace/viewer'
import { MetadataContent, RetrievedSectionContent } from './ResultContent'
import { ReconstructedFileContent } from './ReconstructedSources'
import './viewer-page.css'

export function ViewerPage({ document }: { document: ViewerDocument }): React.JSX.Element {
  return (
    <section className="viewer-page">
      <header className="viewer-page__header">
        <span>Viewer</span>
        <h2>{document.title}</h2>
      </header>
      <div className="viewer-page__content">
        {document.kind === 'metadata' ? (
          <MetadataContent item={document.item} />
        ) : document.kind === 'retrieved-section' ? (
          <RetrievedSectionContent section={document.section} agreement={document.agreement} />
        ) : (
          <ReconstructedFileContent file={document.file} />
        )}
      </div>
    </section>
  )
}
