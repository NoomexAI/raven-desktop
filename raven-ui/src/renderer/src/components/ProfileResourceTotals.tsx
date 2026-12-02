import type { ProfileResourceCounts } from '../../../shared/profiles'
import { UiIcon, type UiIconName } from './UiIcon'

const resources = [
  { key: 'knowledges', label: 'Knowledge', icon: 'library' },
  { key: 'conversations', label: 'Conversation', icon: 'chat' }
] satisfies { key: keyof ProfileResourceCounts; label: string; icon: UiIconName }[]

export function ProfileResourceTotals({
  counts,
  variant
}: {
  counts?: ProfileResourceCounts
  variant: 'card' | 'details'
}): React.JSX.Element {
  return (
    <span className={`profile-resource-counts profile-resource-counts--${variant}`}>
      {resources.map(({ key, label, icon }) => {
        const count = counts?.[key]
        const detail = variant === 'details'
        const resourceLabel = count === 1 && !detail ? label : `${label}s`
        return (
          <span
            className="profile-resource-counts__item"
            key={key}
            data-tooltip={count == null ? `${label} count unavailable` : undefined}
          >
            <UiIcon name={icon} size={detail ? 19 : 15} />
            <span className="profile-resource-counts__value">{count?.toLocaleString() ?? '—'}</span>
            <span>{detail ? resourceLabel : resourceLabel.toLowerCase()}</span>
          </span>
        )
      })}
    </span>
  )
}
