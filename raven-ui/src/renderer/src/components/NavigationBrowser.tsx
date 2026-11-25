import { useEffect, useMemo, useRef } from 'react'
import { useNavigationBrowser } from '../backend/useNavigationBrowser'
import { FileSections } from './FileSections'
import { formatResourceDate } from './resourceDate'
import { NavigationMatch, NavigationSearchBar } from './NavigationSearchBar'
import { NavigationMatchNavigation } from './NavigationMatchNavigation'
import { filterBrowseData } from '../workspace/navigation-search'
import './navigation-tools.css'

export function NavigationBrowser({ connected }: { connected: boolean }): React.JSX.Element {
  const browser = useNavigationBrowser(connected)
  const container = useRef<HTMLDivElement>(null)
  const { location, data: loadedData, error, search } = browser.snapshot
  const data = useMemo(
    () => (loadedData ? filterBrowseData(loadedData, location, search) : undefined),
    [loadedData, location, search]
  )
  const searching = Boolean(search.query.trim())
  const hasUnsearched = Boolean(searching && loadedData && loadedData.page.next_cursor !== null)
  const { loadMore, loadingMore } = browser
  useEffect(() => {
    if (connected && hasUnsearched && !loadingMore && !error) void loadMore()
  }, [connected, hasUnsearched, loadingMore, error, loadMore])
  return (
    <div className="navigation-tool" ref={container}>
      <header className="navigation-tool__header">
        <div className="navigation-tool__heading">
          <h2 className="single-line-title" data-tooltip="Navigate">
            Navigate
          </h2>
          {location.kind !== 'knowledges' && (
            <nav className="navigation-tool__breadcrumbs" aria-label="Document navigation">
              <button type="button" onClick={() => browser.navigate({ kind: 'knowledges' })}>
                Knowledges
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                aria-current={location.kind === 'files' ? 'page' : undefined}
                onClick={() => browser.navigate({ kind: 'files', knowledge: location.knowledge })}
              >
                {location.knowledge}
              </button>
              {location.kind === 'sections' && (
                <>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() =>
                      browser.navigate({ kind: 'files', knowledge: location.knowledge })
                    }
                  >
                    {location.file.file_name}
                  </button>
                  <span aria-hidden="true">/</span>
                  <span aria-current="page">
                    {location.view === 'metadata' ? 'Metadata' : 'Content'}
                  </span>
                </>
              )}
            </nav>
          )}
        </div>
        <div className="navigation-tool__history" role="group" aria-label="Navigation history">
          <button
            type="button"
            aria-label="Go back"
            data-tooltip="Go back"
            disabled={!browser.canGoBack}
            onClick={browser.goBack}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m9 4-6 6 6 6M3 10h14" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Go forward"
            data-tooltip="Go forward"
            disabled={!browser.canGoForward}
            onClick={browser.goForward}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m11 4 6 6-6 6M17 10H3" />
            </svg>
          </button>
        </div>
      </header>
      <div className="navigation-tool__search-row">
        <NavigationSearchBar location={location} search={search} onChange={browser.setSearch} />
        {location.kind === 'sections' && (
          <NavigationMatchNavigation container={container} revision={data} />
        )}
      </div>
      <div className="navigation-tool__toolbar">
        <p className="navigation-tool__muted" role="status">
          {searching && data && loadedData
            ? `${data.page.items.length} matches · ${loadedData.page.items.length} ${data.kind} searched${hasUnsearched ? ' · More to search' : ''}`
            : data?.kind === 'files'
              ? `${data.stats.file_count} files · ${data.stats.vector_count} vectors`
              : data
                ? `${data.page.items.length} ${data.kind} shown${data.page.next_cursor !== null ? ' · More available' : ''}`
                : ''}
        </p>
        <button
          type="button"
          aria-label="Refresh browser"
          data-tooltip="Refresh"
          disabled={!connected || browser.loading || browser.loadingMore}
          onClick={browser.refresh}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            <path d="M16 8a6 6 0 1 0 0 5M16 3v5h-5" />
          </svg>
        </button>
      </div>
      {!connected && <p role="status">Connect to RAVEN to browse documents.</p>}
      {browser.loading && (
        <p role="status" className="navigation-tool__muted">
          Loading {location.kind}…
        </p>
      )}
      {error && (
        <div className="navigation-tool__error">
          <p role="alert">{error}</p>
          <button type="button" disabled={!connected} onClick={browser.refresh}>
            Retry
          </button>
        </div>
      )}
      {data && (
        <section
          className="navigation-tool__results"
          aria-label="Navigation results"
          aria-busy={browser.loadingMore}
        >
          {data.kind === 'knowledges' && (
            <ul className="navigation-tool__knowledges">
              {data.page.items.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    className="navigation-tool__knowledge"
                    onClick={() => browser.navigate({ kind: 'files', knowledge: item.name })}
                  >
                    <strong>
                      <span className="single-line-title" data-tooltip={item.name}>
                        <NavigationMatch text={item.name} field="name" search={search} />
                      </span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        aria-hidden="true"
                      >
                        <path d="m6 3 5 5-5 5" />
                      </svg>
                    </strong>
                    {item.user_summary && (
                      <p>
                        <NavigationMatch text={item.user_summary} field="summary" search={search} />
                      </p>
                    )}
                    <small>
                      Created:{' '}
                      <NavigationMatch
                        text={formatResourceDate(item.created_at)}
                        field="createdAt"
                        search={search}
                      />{' '}
                      · {item.count} vectors
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data.kind === 'files' && location.kind === 'files' && (
            <ul className="navigation-tool__files">
              {data.page.items.map((item) => {
                return (
                  <li key={item.file_id} className="navigation-file">
                    <button
                      type="button"
                      className="navigation-file__open"
                      onClick={() =>
                        browser.navigate({
                          kind: 'sections',
                          knowledge: location.knowledge,
                          file: item,
                          view: 'metadata'
                        })
                      }
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        aria-hidden="true"
                        className="navigation-file__chevron"
                      >
                        <path d="m6 3 5 5-5 5" />
                      </svg>
                      <span>
                        <strong className="single-line-title" data-tooltip={item.file_name}>
                          <NavigationMatch text={item.file_name} field="name" search={search} />
                        </strong>
                        <small>
                          <NavigationMatch
                            text={String(item.section_count)}
                            field="sectionCount"
                            search={search}
                          />{' '}
                          sections · Ingested:{' '}
                          <NavigationMatch
                            text={formatResourceDate(item.ingested_at)}
                            field="ingestedAt"
                            search={search}
                          />
                        </small>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {data.kind === 'sections' && location.kind === 'sections' && (
            <>
              <div className="navigation-tool__file-heading">
                <h3 className="single-line-title" data-tooltip={location.file.file_name}>
                  {location.file.file_name}
                </h3>
                <div className="navigation-tool__view-switch" role="group" aria-label="File view">
                  {(['metadata', 'content'] as const).map((view) => (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={location.view === view}
                      onClick={() => browser.navigate({ ...location, view })}
                    >
                      {view === 'metadata' ? 'Metadata' : 'Content'}
                    </button>
                  ))}
                </div>
              </div>
              <FileSections
                sections={data.page.items}
                file={location.file}
                view={location.view}
                search={search}
              />
            </>
          )}
          {data.page.items.length === 0 && (
            <p className="navigation-tool__muted">
              {searching
                ? hasUnsearched && connected && !error
                  ? 'Searching remaining items…'
                  : `No matches for “${search.query.trim()}”.`
                : data.kind === 'knowledges'
                  ? 'No knowledges yet. Create one in Library to get started.'
                  : data.kind === 'files'
                    ? 'No files yet. Ingest a document into this knowledge to get started.'
                    : 'No stored sections found for this file.'}
            </p>
          )}
          {hasUnsearched && data.page.items.length > 0 && connected && !error && (
            <p role="status" className="navigation-tool__muted navigation-tool__searching">
              Searching remaining items…
            </p>
          )}
          {!searching && data.page.next_cursor !== null && (
            <button
              type="button"
              className="navigation-tool__more"
              disabled={!connected || browser.loadingMore}
              onClick={() => void browser.loadMore()}
            >
              {browser.loadingMore ? 'Loading…' : 'Load more'}
            </button>
          )}
        </section>
      )}
    </div>
  )
}
