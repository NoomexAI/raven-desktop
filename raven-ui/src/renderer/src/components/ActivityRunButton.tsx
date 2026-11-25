import { UiIcon } from './UiIcon'
export function ActivityRunButton({
  label,
  disabled,
  onClick
}: {
  label: string
  disabled?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      className="activity-card__run"
      type="button"
      aria-label={label}
      data-tooltip={label}
      disabled={disabled}
      onClick={onClick}
    >
      <UiIcon name="play" />
    </button>
  )
}
