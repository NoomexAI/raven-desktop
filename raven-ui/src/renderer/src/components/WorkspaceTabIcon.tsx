import type { WorkspaceTab } from '../workspace/tabs'
import { UiIcon, type UiIconName } from './UiIcon'

const icons: Record<WorkspaceTab['kind'], UiIconName> = {
  pack: 'archive',
  activity: 'sections',
  navigation: 'navigate',
  retrieval: 'search',
  find: 'search',
  reconstruction: 'reconstruct',
  viewer: 'viewer'
}

export function WorkspaceTabIcon({ kind }: { kind: WorkspaceTab['kind'] }): React.JSX.Element {
  return <UiIcon name={icons[kind]} size={14} className="workspace-tabs__type-icon" />
}
