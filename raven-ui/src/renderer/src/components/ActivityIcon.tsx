import type { ActivityKind } from '../../../shared/activities'
import { UiIcon, type UiIconName } from './UiIcon'

export type ActivityIconKind =
  | ActivityKind
  | 'references'
  | 'agent'
  | 'memory'
  | 'preference'
  | 'result'
  | 'prompt'
  | 'thinking'
  | 'tools'
  | 'response'

const icons: Record<ActivityIconKind, UiIconName> = {
  result: 'result',
  memory: 'history',
  preference: 'bookmark',
  agent: 'chat',
  prompt: 'chat',
  thinking: 'thinking',
  tools: 'tools',
  response: 'chat',
  references: 'link',
  list_knowledges: 'library',
  list_files: 'file',
  list_sections: 'sections',
  retrieval: 'search',
  reconstruction: 'reconstruct'
}

export function ActivityIcon({
  kind,
  className,
  size = 16
}: {
  kind: ActivityIconKind
  className?: string
  size?: number
}): React.JSX.Element {
  return <UiIcon name={icons[kind]} size={size} className={className} />
}
