export function Chevron({
  size = 16,
  expanded = true
}: {
  size?: number
  expanded?: boolean
}): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <path d={expanded ? 'm4 6 4 4 4-4' : 'm6 4 4 4-4 4'} />
    </svg>
  )
}
