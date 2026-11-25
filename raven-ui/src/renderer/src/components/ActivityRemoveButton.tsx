import { UiIcon } from './UiIcon'
export function ActivityRemoveButton({
  disabled,
  label,
  onClick
}: {
  disabled?: boolean
  label: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      className="activity-card__remove"
      type="button"
      aria-label={label}
      data-tooltip={label}
      onClick={onClick}
      disabled={disabled}
    >
      <UiIcon name="trash" />
    </button>
  )
}
