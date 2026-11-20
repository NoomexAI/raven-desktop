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
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        aria-hidden="true"
      >
        <path d="M3 4h10M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.5 6.5v4.5M9.5 6.5v4.5" />
      </svg>
    </button>
  )
}
