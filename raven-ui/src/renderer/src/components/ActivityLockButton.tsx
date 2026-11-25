import { UiIcon } from './UiIcon'
export function ActivityLockButton({
  locked,
  onClick
}: {
  locked: boolean
  onClick: () => void
}): React.JSX.Element {
  const label = locked ? 'Unlock tool scrolling' : 'Lock tool at the top'
  return (
    <button
      type="button"
      className="activity-card__lock"
      aria-label={label}
      aria-pressed={locked}
      data-tooltip={label}
      onClick={onClick}
    >
      <UiIcon name={locked ? 'lock' : 'unlock'} />
    </button>
  )
}
