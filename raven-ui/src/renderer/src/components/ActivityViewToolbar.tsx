import { UiIcon } from './UiIcon'

export function ActivityViewToolbar({
  compact,
  onToggleCompact,
  allExpanded,
  onToggleAll,
  headersExpanded,
  onToggleHeaders
}: {
  compact: boolean
  onToggleCompact: () => void
  allExpanded: boolean
  onToggleAll: () => void
  headersExpanded: boolean
  onToggleHeaders: () => void
}): React.JSX.Element {
  return (
    <div className="activity-view-toolbar" role="group" aria-label="Activity view controls">
      <button type="button" onClick={onToggleAll}>
        <ToolbarIcon kind={allExpanded ? 'collapse' : 'expand'} />
        {allExpanded ? 'Collapse all' : 'Expand all'}
      </button>
      <button type="button" onClick={onToggleHeaders}>
        <ToolbarIcon kind={headersExpanded ? 'chevron-right' : 'chevron-down'} />
        {headersExpanded ? 'Collapse headers' : 'Expand headers'}
      </button>
      <button
        type="button"
        aria-pressed={compact}
        data-tooltip="Toggle compact view"
        onClick={onToggleCompact}
      >
        <ToolbarIcon kind="compact" />
        Compact view
      </button>
    </div>
  )
}

function ToolbarIcon({
  kind
}: {
  kind: 'expand' | 'collapse' | 'compact' | 'chevron-right' | 'chevron-down'
}): React.JSX.Element {
  return <UiIcon name={kind} />
}
