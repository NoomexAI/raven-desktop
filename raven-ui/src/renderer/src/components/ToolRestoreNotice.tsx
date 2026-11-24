export function ToolRestoreNotice({
  loading,
  warnings
}: {
  loading: boolean
  warnings: string[]
}): React.JSX.Element {
  return (
    <>
      {loading && (
        <p role="status" className="retrieval-page__muted">
          Loading saved results from the library…
        </p>
      )}
      {warnings.length > 0 && (
        <details className="find-page__errors">
          <summary>Some saved sources are unavailable ({warnings.length})</summary>
          {warnings.map((warning, index) => (
            <p key={index}>{warning}</p>
          ))}
        </details>
      )}
    </>
  )
}
