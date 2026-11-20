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
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        aria-hidden="true"
      >
        <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
        <path
          d={
            locked ? 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2M8 9.5v2' : 'M5.5 7V5a2.5 2.5 0 0 1 4.8-1M8 9.5v2'
          }
        />
      </svg>
    </button>
  )
}
