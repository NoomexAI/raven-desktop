import { UiIcon } from './UiIcon'

export function Chevron({
  size = 16,
  expanded = true
}: {
  size?: number
  expanded?: boolean
}): React.JSX.Element {
  return <UiIcon name={expanded ? 'chevron-down' : 'chevron-right'} size={size} />
}
