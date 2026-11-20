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
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M5 2.8a.5.5 0 0 1 .76-.43l7.2 5.2a.53.53 0 0 1 0 .86l-7.2 5.2A.5.5 0 0 1 5 13.2Z" />
      </svg>
    </button>
  )
}
